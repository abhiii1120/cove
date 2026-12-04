import type { Request, Response } from "express";
import type { RequestMessage } from "../types/chat.js";
import {
  getConversationTitle,
  streamAssistantResponse,
} from "../services/ai.service.js";
import unauthorizedError from "../utils/errors/unauthorized.js";
import { conversationDao } from "../dao/conversation.dao.js";
import { messageDao } from "../dao/message.dao.js";
import { contextDao } from "../dao/context.dao.js";
import { documentDao } from "../dao/document.dao.js";
import { retrieveRelevantChunks } from "../services/rag.service.js";
import type { DocumentSource } from "../types/chat.js";
import notFound from "../utils/errors/notFound.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

/**
 * @GET /api/vi/chat/conversations
 * this api returns all the conversation's title of the current logged in user.
 */
export const listConversation = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("unauthorized access");
  }

  const conversations = await conversationDao.findConversationsByUser(
    user.userId,
  );

  res.status(200).json({
    conversations: conversations.map((conversation) => ({
      id: conversation._id.toString(),
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    })),
  });
};

/**
 * @GET /api/vi/chat/conversations/:conversationId
 * this api returns all messages of particular conversation
 */
export const getConversation = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("Unauthorized error");
  }
  console.log(req.params.conversationId, user.userId);

  const conversation = await conversationDao.findConversationByIdAndUser(
    String(req.params.conversationId),
    user.userId,
  );

  if (!conversation) {
    throw new notFound("Conversation not found");
  }

  const [rawMessages, documents] = await Promise.all([
    messageDao.findMessagesByConversation(conversation._id.toString()),
    documentDao.findDocumentsByConversation(
      conversation._id.toString(),
      user.userId,
    ),
  ]);

  const messages = rawMessages.filter(
    (message) =>
      message.author === "user" ||
      (message.author === "ai" && message.toolCalls?.length === 0),
  );

  res.status(200).json({
    conversation: {
      id: conversation._id.toString(),
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      documents: documents.map((doc) => ({
        id: doc._id.toString(),
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        chunkCount: doc.chunkCount,
        pageCount: doc.pageCount,
        createdAt: doc.createdAt,
      })),
      messages: messages.map((message) => ({
        id: message._id.toString(),
        author: message.author,
        content: message.content,
        sources: message.sources ?? [],
        createdAt: message.createdAt,
      })),
    },
  });
};

/**
 * @POST /api/v1/chat/conversation
 *
 * req.body{
 *      message:string,
 *      conversationId?:string,
 * }
 */
export const chatController = async (
  req: Request<{}, {}, RequestMessage>,
  res: Response,
) => {
  let { message, conversationId } = req.body;
  let conversationTitle: string;
  const user = req.user;

  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  let titlePromise: Promise<string | null> | null = null;
  const userMemoryPromise = contextDao
    .readContextByUser({ userId: user.userId })
    .catch(() => undefined);

  if (!conversationId) {
    conversationTitle = message.trim().slice(0, 30) || "New Chat";
    const newConversation = await conversationDao.createConversation({
      userId: user.userId,
      title: conversationTitle,
    });
    conversationId = newConversation._id.toString();

    titlePromise = getConversationTitle({ message })
      .then(async (generatedTitle) => {
        if (generatedTitle && generatedTitle !== conversationTitle) {
          await conversationDao.updateTitle(conversationId!, generatedTitle);
          return generatedTitle;
        }
        return null;
      })
      .catch((err) => {
        console.error("Background title generation failed:", err);
        return null;
      });
  } else {
    const conversation = await conversationDao.findConversationByIdAndUser(
      conversationId,
      user.userId,
    );
    if (!conversation) {
      throw new notFound("Conversation not found");
    }
    conversationTitle = conversation.title;
  }

  await messageDao.createMessage({
    content: message,
    author: "user",
    conversation: conversationId,
  });

  const [messages, userMemory, retrievedChunks] = await Promise.all([
    messageDao.findMessagesByConversation(conversationId),
    userMemoryPromise,
    retrieveRelevantChunks({
      conversationId,
      userId: user.userId,
      query: message,
      topK: 5,
    }),
  ]);

  const sources: DocumentSource[] = retrievedChunks.map(
    ({ content: _content, ...source }) => source,
  );

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Conversation-Id", conversationId);
  res.setHeader("X-Conversation-Title", encodeURIComponent(conversationTitle));
  res.flushHeaders?.();

  if (sources.length > 0) {
    res.write(`event: sources\ndata: ${JSON.stringify(sources)}\n\n`);
  }

  try {
    for await (const item of streamAssistantResponse({
      messages,
      userId: user.userId,
      ...(userMemory ? { userMemory } : {}),
      retrievedChunks,
    })) {
      if (item.event === "token") {
        res.write(`data: ${JSON.stringify(item.text)}\n\n`);
      } else if (item.event === "persist_ai") {
        await messageDao.createMessage({
          content: item.content,
          author: "ai",
          conversation: conversationId,
          toolCalls: item.toolCalls,
          ...(item.toolCalls.length === 0 && sources.length > 0
            ? { sources }
            : {}),
        });
      } else if (item.event === "persist_tool") {
        await messageDao.createMessage({
          content: item.content,
          author: "tool",
          conversation: conversationId,
          toolCallId: item.toolCallId,
        });
      }
    }

    if (titlePromise) {
      const updatedTitle = await titlePromise;
      if (updatedTitle) {
        res.write(
          `event: title\ndata: ${JSON.stringify({ conversationId, title: updatedTitle })}\n\n`,
        );
      }
    }
  } catch (error) {
    console.error("Error while streaming AI response:", error);
    const friendlyError = toFriendlyAiError(error);
    res.write(
      `event: error\ndata: ${JSON.stringify({ message: friendlyError.message })}\n\n`,
    );
  }

  res.end();
};
