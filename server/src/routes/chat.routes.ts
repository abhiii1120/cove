import { Router } from "express";
import {
  conversationIdValidation,
  documentIdValidation,
  sendMessageValidation,
} from "../validations/chat.validation.js";
import { validateRequest } from "../validations/validate-request.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import {
  chatController,
  getConversation,
  listConversation,
} from "../controllers/chat.controller.js";
import {
  deleteDocument,
  uploadDocument,
  uploadMiddleware,
} from "../controllers/document.controller.js";
import { authUserMiddleware } from "../middlewares/auth-user.js";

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

chatRouter.post(
  "/conversation",
  sendMessageValidation,
  validateRequest,
  authUserMiddleware,
  asyncHandler(chatController),
);

chatRouter.post(
  "/documents",
  authUserMiddleware,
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

export { chatRouter };
