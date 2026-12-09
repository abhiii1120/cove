import { type Message, type MongoMessage } from "./../types/chat.js";
import {
  messageModel,
  type messageDocument,
} from "./../models/message.model.js";

class MessageDao {
  async createMessage(messageData: Message): Promise<messageDocument> {
    const {
      content,
      author,
      conversation,
      toolCallId,
      toolCalls,
      sources,
      images,
      pdfs,
    } = messageData;

    const message = await messageModel.create({
      content,
      author,
      conversation,
      toolCallId,
      toolCalls,
      ...(sources?.length ? { sources } : {}),
      ...(images?.length ? { images } : {}),
      ...(pdfs?.length ? { pdfs } : {}),
    });
    return message;
  }

  async findMessagesByConversation(
    conversation: string,
  ): Promise<MongoMessage[]> {
    return (
      await messageModel.find({ conversation }).sort({ createdAt: 1 }).lean()
    ).map((message) => ({
      _id: message._id.toString(),
      content: message.content,
      author: message.author,
      conversation: message.conversation.toString(),
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
      toolCallId: message.toolCallId,
      toolCalls: message.toolCalls,
      sources: message.sources?.map((s) => ({
        documentId: s.documentId ?? "",
        fileName: s.fileName ?? "",
        pageNumber: s.pageNumber ?? null,
        chunkIndex: s.chunkIndex ?? 0,
        score: s.score ?? 0,
        snippet: s.snippet ?? "",
      })),
      images: message.images?.map((img) => ({
        dataUrl: img.dataUrl ?? "",
        mimeType: img.mimeType ?? "image/png",
        name: img.name ?? null,
      })),
      pdfs: message.pdfs?.map((pdf) => ({
        fileName: pdf.fileName ?? "cove-document.pdf",
        title: pdf.title ?? "Cove Document",
        content: pdf.content ?? "",
      })),
    }));
  }

  async deleteTrailingAssistantMessages(conversationId: string) {
    const lastUserMessage = await messageModel
      .findOne({ conversation: conversationId, author: "user" })
      .sort({ _id: -1 })
      .lean();

    if (!lastUserMessage) return null;

    await messageModel.deleteMany({
      conversation: conversationId,
      _id: { $gt: lastUserMessage._id },
    });

    return lastUserMessage;
  }
}

export const messageDao = new MessageDao();
