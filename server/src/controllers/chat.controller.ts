import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import type { RequestMessage } from "../types/chat.js";
import {
  generatePdfDocumentContent,
  getConversationTitle,
  streamAssistantResponse,
} from "../services/ai.service.js";
import {
  detectImageIntent,
  generateOrEditImage,
} from "../services/image.service.js";
import {
  detectPdfIntent,
  sanitizePdfFileName,
} from "../services/pdf.service.js";
import unauthorizedError from "../utils/errors/unauthorized.js";
import { conversationDao } from "../dao/conversation.dao.js";
import { messageDao } from "../dao/message.dao.js";
import { contextDao } from "../dao/context.dao.js";
import { documentDao } from "../dao/document.dao.js";
import { DAILY_TOKEN_LIMIT, userDao } from "../dao/user.dao.js";
import { retrieveRelevantChunks } from "../services/rag.service.js";
import { getResultFromWeb } from "../services/web.service.js";
import type { DocumentSource } from "../types/chat.js";
import { ApiError } from "../utils/errors/apiError.js";
import BadRequestError from "../utils/errors/badRequest.js";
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
        images: message.images ?? [],
        pdfs: message.pdfs ?? [],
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
  let { conversationId } = req.body;
  const rawText = typeof req.body.message === "string" ? req.body.message.trim() : "";
  const images = Array.isArray(req.body.images) ? req.body.images : [];
  const webSearch = Boolean(req.body.webSearch);
  const regenerate = Boolean(req.body.regenerate);
  const generateImage = Boolean(req.body.generateImage);
  const generatePdf = Boolean(req.body.generatePdf);
  let message =
    rawText ||
    (generateImage
      ? "Generate a creative image."
      : generatePdf
        ? "Create a PDF summary of our conversation."
        : "Analyze the attached image(s).");

  let conversationTitle: string;
  const user = req.user;

  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  if (regenerate && !conversationId) {
    throw new BadRequestError("conversationId is required to regenerate");
  }

  const tokenQuota = await userDao.getDailyTokenUsage(user.userId);
  if (tokenQuota.remaining <= 0) {
    throw new ApiError(
      `Daily limit of ${DAILY_TOKEN_LIMIT.toLocaleString()} tokens reached. Your quota resets at midnight UTC.`,
      "",
      StatusCodes.TOO_MANY_REQUESTS,
    );
  }

  let titlePromise: Promise<string | null> | null = null;
  const userMemoryPromise = contextDao
    .readContextByUser({ userId: user.userId })
    .catch(() => undefined);

  if (!conversationId) {
    conversationTitle = message.slice(0, 30) || "New Chat";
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

  if (regenerate) {
    const lastUserMessage =
      await messageDao.deleteTrailingAssistantMessages(conversationId);
    if (!lastUserMessage) {
      throw new BadRequestError("No user message found to regenerate from");
    }
    message = lastUserMessage.content;
  } else {
    await messageDao.createMessage({
      content: message,
      author: "user",
      conversation: conversationId,
      ...(images.length ? { images } : {}),
    });
  }

  const webSearchPromise = webSearch
    ? getResultFromWeb({ query: message }).catch((err) => {
        console.error("Forced web search failed:", err);
        throw new ApiError(
          "Web search failed. Please try again or turn off Web search mode.",
          err instanceof Error ? err.message : "",
          502,
        );
      })
    : Promise.resolve(undefined);

  const [messages, userMemory, retrievedChunks, webSearchResult] =
    await Promise.all([
      messageDao.findMessagesByConversation(conversationId),
      userMemoryPromise,
      retrieveRelevantChunks({
        conversationId,
        userId: user.userId,
        query: message,
        topK: 5,
      }),
      webSearchPromise,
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

  const abortController = new AbortController();
  let streamCompleted = false;
  let partialAiContent = "";
  let persistedFinalAi = false;
  let tokensConsumed = 0;

  res.on("close", () => {
    if (!streamCompleted) {
      abortController.abort();
    }
  });

  try {
    const latestHistoryImages =
      images.length > 0
        ? images
        : ([...messages]
            .reverse()
            .find((m) => m.images && m.images.length > 0)?.images ?? []);

    const referencesExistingImage =
      /\b(edit|modify|change|replace|remove|add|turn|transform|restyle|colorize|make\s+(it|this|that|the\s+(image|photo|picture))|previous\s+(image|photo|picture))\b/i.test(
        message,
      );

    const shouldGenerateImage =
      generateImage ||
      (!generatePdf &&
        detectImageIntent(message, latestHistoryImages.length > 0));
    const shouldGeneratePdf =
      !shouldGenerateImage && (generatePdf || detectPdfIntent(message));

    if (shouldGenerateImage) {
      const inputImages =
        images.length > 0
          ? images
          : referencesExistingImage
            ? latestHistoryImages
            : [];

      const imageResult = await generateOrEditImage({
        prompt: message,
        inputImages,
        signal: abortController.signal,
      });

      if (!abortController.signal.aborted) {
        partialAiContent = imageResult.text;
        res.write(`data: ${JSON.stringify(imageResult.text)}\n\n`);
        if (imageResult.images.length > 0) {
          res.write(
            `event: images\ndata: ${JSON.stringify(imageResult.images)}\n\n`,
          );
        }
        persistedFinalAi = true;
        await messageDao.createMessage({
          content: imageResult.text,
          author: "ai",
          conversation: conversationId,
          toolCalls: [],
          ...(imageResult.images.length > 0
            ? { images: imageResult.images }
            : {}),
        });
        tokensConsumed += imageResult.totalTokens;
      }
    } else if (shouldGeneratePdf) {
      const pdfResult = await generatePdfDocumentContent({
        messages,
        ...(userMemory ? { userMemory } : {}),
        retrievedChunks,
        ...(webSearchResult ? { webSearchResult } : {}),
      });

      if (!abortController.signal.aborted) {
        const pdfAttachment = {
          fileName: sanitizePdfFileName(pdfResult.title),
          title: pdfResult.title,
          content: pdfResult.documentContent,
        };
        partialAiContent = pdfResult.summary;
        res.write(`data: ${JSON.stringify(pdfResult.summary)}\n\n`);
        res.write(`event: pdf\ndata: ${JSON.stringify([pdfAttachment])}\n\n`);
        persistedFinalAi = true;
        await messageDao.createMessage({
          content: pdfResult.summary,
          author: "ai",
          conversation: conversationId,
          toolCalls: [],
          pdfs: [pdfAttachment],
          ...(sources.length > 0 ? { sources } : {}),
        });
        tokensConsumed += pdfResult.totalTokens;
      }
    } else {
      for await (const item of streamAssistantResponse({
        messages,
        userId: user.userId,
        ...(userMemory ? { userMemory } : {}),
        retrievedChunks,
        ...(webSearchResult ? { webSearchResult } : {}),
        signal: abortController.signal,
      })) {
        if (abortController.signal.aborted) break;

        if (item.event === "token") {
          partialAiContent += item.text;
          res.write(`data: ${JSON.stringify(item.text)}\n\n`);
        } else if (item.event === "persist_ai") {
          persistedFinalAi = true;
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
        } else if (item.event === "usage") {
          tokensConsumed += item.totalTokens;
        }
      }
    }

    if (
      abortController.signal.aborted &&
      !persistedFinalAi &&
      partialAiContent.trim().length > 0
    ) {
      await messageDao.createMessage({
        content: partialAiContent,
        author: "ai",
        conversation: conversationId,
        ...(sources.length > 0 ? { sources } : {}),
      });
    }

    streamCompleted = true;

    if (tokensConsumed > 0) {
      const updatedQuota = await userDao
        .consumeDailyTokens(user.userId, tokensConsumed)
        .catch(() => null);
      if (updatedQuota && !abortController.signal.aborted && !res.writableEnded) {
        res.write(`event: usage\ndata: ${JSON.stringify(updatedQuota)}\n\n`);
      }
    }

    if (!abortController.signal.aborted && titlePromise) {
      const updatedTitle = await titlePromise;
      if (updatedTitle) {
        res.write(
          `event: title\ndata: ${JSON.stringify({ conversationId, title: updatedTitle })}\n\n`,
        );
      }
    }
  } catch (error) {
    if (!abortController.signal.aborted) {
      console.error("Error while streaming AI response:", error);
      const friendlyError = toFriendlyAiError(error);
      res.write(
        `event: error\ndata: ${JSON.stringify({ message: friendlyError.message })}\n\n`,
      );
    }
  }

  if (!res.writableEnded) {
    res.end();
  }
};

export const renameConversation = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  const conversationId = String(req.params.conversationId);
  const title = String(req.body.title).trim();

  const updated = await conversationDao.renameConversation(
    conversationId,
    user.userId,
    title,
  );
  if (!updated) {
    throw new notFound("Conversation not found");
  }

  res.status(200).json({
    conversation: {
      id: updated._id.toString(),
      title: updated.title,
      updatedAt: updated.updatedAt,
    },
  });
};

export const deleteConversation = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  const conversationId = String(req.params.conversationId);
  const deleted = await conversationDao.deleteConversation(
    conversationId,
    user.userId,
  );
  if (!deleted) {
    throw new notFound("Conversation not found");
  }

  res.status(200).json({
    message: "Conversation deleted",
    conversationId,
  });
};
