import { Router } from "express";
import {
  conversationIdValidation,
  documentIdValidation,
  exportPdfValidation,
  renameConversationValidation,
  sendMessageValidation,
} from "../validations/chat.validation.js";
import { validateRequest } from "../validations/validate-request.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import {
  chatController,
  deleteConversation,
  getConversation,
  listConversation,
  renameConversation,
} from "../controllers/chat.controller.js";
import {
  deleteDocument,
  uploadDocument,
  uploadMiddleware,
} from "../controllers/document.controller.js";
import { exportPdfController } from "../controllers/pdf.controller.js";
import { authUserMiddleware } from "../middlewares/auth-user.js";
import {
  chatRateLimiter,
  uploadRateLimiter,
} from "../middlewares/rateLimiter.js";

const chatRouter = Router();

chatRouter.get(
  "/conversations",
  authUserMiddleware,
  asyncHandler(listConversation),
);
chatRouter.get(
  "/conversations/:conversationId",
  authUserMiddleware,
  conversationIdValidation,
  validateRequest,
  asyncHandler(getConversation),
);

chatRouter.patch(
  "/conversations/:conversationId",
  authUserMiddleware,
  renameConversationValidation,
  validateRequest,
  asyncHandler(renameConversation),
);

chatRouter.delete(
  "/conversations/:conversationId",
  authUserMiddleware,
  conversationIdValidation,
  validateRequest,
  asyncHandler(deleteConversation),
);

chatRouter.post(
  "/conversation",
  authUserMiddleware,
  chatRateLimiter,
  sendMessageValidation,
  validateRequest,
  asyncHandler(chatController),
);

chatRouter.post(
  "/documents",
  authUserMiddleware,
  uploadRateLimiter,
  uploadMiddleware.single("file"),
  asyncHandler(uploadDocument),
);

chatRouter.delete(
  "/documents/:documentId",
  authUserMiddleware,
  documentIdValidation,
  validateRequest,
  asyncHandler(deleteDocument),
);

chatRouter.post(
  "/pdf",
  authUserMiddleware,
  exportPdfValidation,
  validateRequest,
  asyncHandler(exportPdfController),
);

export { chatRouter };
