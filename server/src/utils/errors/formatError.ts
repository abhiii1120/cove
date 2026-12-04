import { StatusCodes } from "http-status-codes";
import { ApiError } from "./apiError.js";
import { isProduction } from "../../config/env.js";

export type FormattedError = {
  statusCode: number;
  message: string;
};

function getNumericStatus(err: Record<string, unknown>): number | undefined {
  const raw =
    err.statusCode ??
    err.status ??
    (err.response as Record<string, unknown> | undefined)?.status;
  return typeof raw === "number" && raw >= 400 && raw < 600 ? raw : undefined;
}

function getErrorCode(err: Record<string, unknown>): string | undefined {
  const direct = err.code;
  if (typeof direct === "string") return direct;
  const cause = err.cause as Record<string, unknown> | undefined;
  return typeof cause?.code === "string" ? cause.code : undefined;
}

export function toFriendlyAiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  const errObj = (error && typeof error === "object" ? error : {}) as Record<
    string,
    unknown
  >;
  const status = getNumericStatus(errObj);
  const code = getErrorCode(errObj);
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (status === 401 || status === 403 || /api key|unauthorized|invalid.*key/i.test(rawMessage)) {
    return new ApiError(
      "AI service authentication failed. Please check the API key configuration.",
      rawMessage,
      StatusCodes.BAD_GATEWAY,
    );
  }

  if (
    status === 429 ||
    /rate limit|too many requests|quota|resource_exhausted/i.test(rawMessage)
  ) {
    return new ApiError(
      "AI service rate limit reached. Please wait a moment and try again.",
      rawMessage,
      StatusCodes.TOO_MANY_REQUESTS,
    );
  }

  if (
    status === 408 ||
    status === 504 ||
    code === "ETIMEDOUT" ||
    code === "UND_ERR_HEADERS_TIMEOUT" ||
    (error instanceof Error && error.name === "AbortError")
  ) {
    return new ApiError(
      "The AI service took too long to respond. Please try again.",
      rawMessage,
      StatusCodes.GATEWAY_TIMEOUT,
    );
  }

  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ECONNRESET" ||
    /fetch failed|network/i.test(rawMessage)
  ) {
    return new ApiError(
      "Unable to reach the AI service right now. Please try again shortly.",
      rawMessage,
      StatusCodes.SERVICE_UNAVAILABLE,
    );
  }

  if (
    /failed to parse stream|error parsing json response|error reading from the stream|empty ai response/i.test(
      rawMessage,
    )
  ) {
    return new ApiError(
      "The AI response stream was interrupted. Please try again.",
      rawMessage,
      StatusCodes.BAD_GATEWAY,
    );
  }

  if (status && status >= 500) {
    return new ApiError(
      "The AI service is temporarily unavailable. Please try again shortly.",
      rawMessage,
      StatusCodes.BAD_GATEWAY,
    );
  }

  return new ApiError(
    "Unable to generate an AI response right now. Please try again.",
    rawMessage,
    StatusCodes.BAD_GATEWAY,
  );
}

export function formatError(error: unknown): FormattedError {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR,
      message: error.message || "Something went wrong",
    };
  }

  const errObj = (error && typeof error === "object" ? error : {}) as Record<
    string,
    unknown
  >;
  const name = error instanceof Error ? error.name : undefined;

  if (name === "ValidationError") {
    const errorsMap = errObj.errors as
      | Record<string, { message?: string }>
      | undefined;
    const firstMsg = errorsMap
      ? Object.values(errorsMap)[0]?.message
      : undefined;
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message: firstMsg || "Please check your input and try again.",
    };
  }

  if (errObj.code === 11000) {
    const keyPattern = errObj.keyPattern as Record<string, unknown> | undefined;
    const field = keyPattern ? Object.keys(keyPattern)[0] : undefined;
    const message =
      field === "email"
        ? "An account with this email already exists."
        : "A record with these details already exists.";
    return {
      statusCode: StatusCodes.CONFLICT,
      message,
    };
  }

  if (name === "CastError") {
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message: "Invalid identifier format.",
    };
  }

  if (name === "TokenExpiredError" || name === "JsonWebTokenError") {
    return {
      statusCode: StatusCodes.UNAUTHORIZED,
      message: "Your session has expired. Please sign in again.",
    };
  }

  if (error instanceof SyntaxError && "body" in errObj) {
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message: "Invalid request payload.",
    };
  }

  if (errObj.type === "entity.too.large" || getNumericStatus(errObj) === 413) {
    return {
      statusCode: StatusCodes.REQUEST_TOO_LONG,
      message: "Upload is too large. Please use smaller images (max 5 MB each).",
    };
  }

  if (name === "MulterError") {
    const code = errObj.code;
    return {
      statusCode: StatusCodes.BAD_REQUEST,
      message:
        code === "LIMIT_FILE_SIZE"
          ? "File is too large. Maximum allowed size is 10 MB."
          : "Unable to process uploaded file.",
    };
  }

  const rawMessage = error instanceof Error ? error.message : "";
  const statusCode = getNumericStatus(errObj) ?? StatusCodes.INTERNAL_SERVER_ERROR;

  return {
    statusCode,
    message:
      !isProduction && rawMessage
        ? rawMessage
        : "Something went wrong on the server. Please try again shortly.",
  };
}
