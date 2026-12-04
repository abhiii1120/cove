import type { Request, Response } from "express";
import multer from "multer";
import { Types } from "mongoose";
import { conversationDao } from "../dao/conversation.dao.js";
import { documentDao } from "../dao/document.dao.js";
import { indexConversationDocument } from "../services/rag.service.js";
import BadRequestError from "../utils/errors/badRequest.js";
import notFound from "../utils/errors/notFound.js";
import unauthorizedError from "../utils/errors/unauthorized.js";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

function buildTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").trim() || fileName.trim();
  if (base.length >= 3) return base.slice(0, 30);
  return "Document Chat";
}

export const uploadDocument = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  const file = req.file;
  if (!file) {
    throw new BadRequestError("Please select a file to upload.");
  }

  let conversationId =
    typeof req.body?.conversationId === "string"
      ? req.body.conversationId.trim()
      : "";
  let conversationTitle = "";
  let createdNewConversation = false;

  if (conversationId) {
    if (!Types.ObjectId.isValid(conversationId)) {
      throw new BadRequestError(
        "Conversation ID must be a valid MongoDB ObjectId.",
      );
    }
    const existing = await conversationDao.findConversationByIdAndUser(
      conversationId,
      user.userId,
    );
    if (!existing) {
      throw new notFound("Conversation not found");
    }
    conversationTitle = existing.title;
  } else {
    conversationTitle = buildTitleFromFileName(file.originalname);
    const created = await conversationDao.createConversation({
      userId: user.userId,
      title: conversationTitle,
    });
    conversationId = created._id.toString();
    createdNewConversation = true;
  }

  try {
    const document = await indexConversationDocument({
      userId: user.userId,
      conversationId,
      fileName: file.originalname,
      mimeType: file.mimetype || "application/octet-stream",
      fileSize: file.size,
      buffer: file.buffer,
    });

    res.status(201).json({
      conversationId,
      title: conversationTitle,
      document,
    });
  } catch (error) {
    if (createdNewConversation) {
      await conversationDao
        .findConversationByIdAndUser(conversationId, user.userId)
        .then(async (doc) => {
          if (doc) {
            const { conversationModel } = await import(
              "../models/conversation.model.js"
            );
            await conversationModel.deleteOne({ _id: conversationId });
          }
        })
        .catch(() => undefined);
    }
    throw error;
  }
};

export const deleteDocument = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) {
    throw new unauthorizedError("Unauthorized access");
  }

  const documentId = String(req.params.documentId);
  const deleted = await documentDao.deleteDocumentById(documentId, user.userId);
  if (!deleted) {
    throw new notFound("Document not found");
  }

  res.status(200).json({
    message: "Document removed",
    documentId,
  });
};
