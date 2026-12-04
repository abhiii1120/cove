import type { NextFunction, Request, Response } from "express";
import { formatError } from "../utils/errors/formatError.js";

const ErrorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (res.headersSent) {
    res.end();
    return;
  }

  const { statusCode, message } = formatError(error);

  return res.status(statusCode).json({
    message,
    success: false,
  });
};

export default ErrorHandler;