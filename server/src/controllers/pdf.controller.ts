import type { Request, Response } from "express";
import unauthorizedError from "../utils/errors/unauthorized.js";
import BadRequestError from "../utils/errors/badRequest.js";
import { renderPdfBuffer, sanitizePdfFileName } from "../services/pdf.service.js";

/**
 * @POST /api/v1/chat/pdf
 * Generates and streams a downloadable PDF from provided title and markdown/text content.
 */
export const exportPdfController = async (req: Request, res: Response) => {
  if (!req.user) {
    throw new unauthorizedError("Unauthorized access");
  }

  const rawContent =
    typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!rawContent) {
    throw new BadRequestError("PDF content is required");
  }

  const title =
    typeof req.body?.title === "string" && req.body.title.trim()
      ? req.body.title.trim().slice(0, 120)
      : "Cove Document";

  const fileName =
    typeof req.body?.fileName === "string" && req.body.fileName.trim()
      ? sanitizePdfFileName(req.body.fileName.replace(/\.pdf$/i, ""))
      : sanitizePdfFileName(title);

  const pdfBuffer = await renderPdfBuffer({
    title,
    content: rawContent,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.setHeader("Content-Length", String(pdfBuffer.length));
  res.status(200).send(pdfBuffer);
};
