import { documentModel } from "../models/document.model.js";
import { documentChunkModel } from "../models/documentChunk.model.js";

class DocumentDao {
  async createDocument(input: {
    userId: string;
    conversationId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    chunkCount: number;
    pageCount?: number | null;
  }) {
    return documentModel.create({
      user: input.userId,
      conversation: input.conversationId,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      chunkCount: input.chunkCount,
      pageCount: input.pageCount ?? null,
    });
  }

  async findDocumentsByConversation(conversationId: string, userId: string) {
    return documentModel
      .find({ conversation: conversationId, user: userId })
      .sort({ createdAt: 1 })
      .lean();
  }

  async countDocumentsByConversation(conversationId: string, userId: string) {
    return documentModel.countDocuments({
      conversation: conversationId,
      user: userId,
    });
  }

  async findDocumentByIdAndUser(documentId: string, userId: string) {
    return documentModel
      .findOne({ _id: documentId, user: userId })
      .lean();
  }

  async deleteDocumentById(documentId: string, userId: string) {
    await documentChunkModel.deleteMany({
      document: documentId,
      user: userId,
    });
    return documentModel.findOneAndDelete({
      _id: documentId,
      user: userId,
    });
  }

  async insertChunks(
    chunks: {
      user: string;
      conversation: string;
      document: string;
      fileName: string;
      chunkIndex: number;
      pageNumber: number | null;
      content: string;
      embedding: number[];
    }[],
  ) {
    if (!chunks.length) return [];
    return documentChunkModel.insertMany(chunks);
  }

  async findChunksByConversation(conversationId: string, userId: string) {
    return documentChunkModel
      .find({ conversation: conversationId, user: userId })
      .select("document fileName chunkIndex pageNumber content embedding")
      .lean();
  }
}

export const documentDao = new DocumentDao();
