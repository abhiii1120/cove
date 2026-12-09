import { body, param } from "express-validator";

const DATA_URL_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_IMAGE_DATA_URL_LENGTH = 7 * 1024 * 1024; // ~5 MB binary

export const sendMessageValidation = [
  body("message")
    .optional()
    .isString()
    .withMessage("Message must be text")
    .custom((value, { req }) => {
      const text = typeof value === "string" ? value.trim() : "";
      const images = Array.isArray(req.body?.images) ? req.body.images : [];
      const regenerate = Boolean(req.body?.regenerate);
      const generatePdf = Boolean(req.body?.generatePdf);
      if (!text && images.length === 0 && !regenerate && !generatePdf) {
        throw new Error("Message or an image attachment is required");
      }
      return true;
    }),
  body().custom((_value, { req }) => {
    const text =
      typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const images = Array.isArray(req.body?.images) ? req.body.images : [];
    const regenerate = Boolean(req.body?.regenerate);
    const generatePdf = Boolean(req.body?.generatePdf);
    if (!text && images.length === 0 && !regenerate && !generatePdf) {
      throw new Error("Message or an image attachment is required");
    }
    return true;
  }),
  body("conversationId")
    .optional()
    .isString()
    .withMessage("Conversation id is required")
    .isMongoId()
    .withMessage("conversation id must be a valid mongodb objectid"),
  body("webSearch")
    .optional()
    .isBoolean()
    .withMessage("webSearch must be a boolean"),
  body("regenerate")
    .optional()
    .isBoolean()
    .withMessage("regenerate must be a boolean"),
  body("generateImage")
    .optional()
    .isBoolean()
    .withMessage("generateImage must be a boolean"),
  body("generatePdf")
    .optional()
    .isBoolean()
    .withMessage("generatePdf must be a boolean"),
  body("images")
    .optional()
    .isArray({ max: 3 })
    .withMessage("You can attach up to 3 images per message"),
  body("images.*.dataUrl")
    .isString()
    .custom((val: string) => {
      if (!DATA_URL_IMAGE_RE.test(val)) {
        throw new Error(
          "Only PNG, JPEG, WEBP, and GIF base64 images are supported",
        );
      }
      if (val.length > MAX_IMAGE_DATA_URL_LENGTH) {
        throw new Error("Each image must be 5 MB or smaller");
      }
      return true;
    }),
  body("images.*.mimeType")
    .isString()
    .notEmpty()
    .withMessage("Image mimeType is required"),
];

export const conversationIdValidation = [
  param("conversationId")
    .isMongoId()
    .withMessage("Conversation ID must be a valid mongodb objectId"),
];

export const documentIdValidation = [
  param("documentId")
    .isMongoId()
    .withMessage("Document ID must be a valid mongodb objectId"),
];

export const renameConversationValidation = [
  param("conversationId")
    .isMongoId()
    .withMessage("Conversation ID must be a valid mongodb objectId"),
  body("title")
    .isString()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage("Title must be between 1 and 80 characters"),
];

export const exportPdfValidation = [
  body("content")
    .isString()
    .trim()
    .isLength({ min: 1 })
    .withMessage("PDF content is required"),
  body("title")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 120 })
    .withMessage("Title must be 120 characters or fewer"),
  body("fileName")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 120 })
    .withMessage("File name must be 120 characters or fewer"),
];
