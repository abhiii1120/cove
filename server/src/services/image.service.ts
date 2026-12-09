import { StatusCodes } from "http-status-codes";
import { env } from "../config/env.js";
import type { ImageAttachment } from "../types/chat.js";
import { ApiError } from "../utils/errors/apiError.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

const TEXT_TO_IMAGE_RE =
  /\b(generate|create|draw|paint|sketch|render|design|illustrate|make|produce)\b.{0,35}\b(an?\s+|some\s+)?(image|picture|photo|photograph|illustration|artwork|drawing|logo|wallpaper|poster|portrait|avatar|sticker)\b|^(draw|sketch|paint)\s+(an?\s+|the\s+|some\s+)?[a-z]/i;

const IMAGE_EDIT_RE =
  /\b(edit|modify|retouch|restyle|transform|convert|upscale|colorize)\b.{0,35}\b(image|photo|picture|portrait|it|this)\b/i;

const ATTACHED_IMAGE_EDIT_RE =
  /^(edit|change|replace|remove|add|turn|transform|restyle|colorize|blur|brighten|darken|crop|make\s+(it|this|that|the\s+\w+))\b/i;

const NON_IMAGE_EXCLUSION_RE =
  /\b(pdf|mermaid|diagram|svg\s+code|html|css|chart|graph|react|component|code)\b/i;

/**
 * Heuristic detector for natural-language image generation or image editing requests.
 */
export function detectImageIntent(
  message: string,
  hasContextImages: boolean,
): boolean {
  const trimmed = message.trim();
  if (!trimmed || NON_IMAGE_EXCLUSION_RE.test(trimmed)) {
    return false;
  }
  if (TEXT_TO_IMAGE_RE.test(trimmed)) {
    return true;
  }
  if (hasContextImages && (IMAGE_EDIT_RE.test(trimmed) || ATTACHED_IMAGE_EDIT_RE.test(trimmed))) {
    return true;
  }
  return false;
}

function extensionFromMime(mimeType: string): string {
  const sub = mimeType.split("/")[1]?.toLowerCase() ?? "png";
  if (sub === "jpeg") return "jpg";
  if (["png", "jpg", "webp", "gif"].includes(sub)) return sub;
  return "png";
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const data = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;]+);base64$/i.exec(header);
  if (!mimeMatch || !data) return null;
  return { mimeType: mimeMatch[1]!, data };
}

type GeminiPart = {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
};

type GeminiImageResponse = {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  usageMetadata?: {
    totalTokenCount?: number;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
};

export type GeneratedImageResult = {
  text: string;
  images: ImageAttachment[];
  totalTokens: number;
};

/**
 * Generates a new image from a text prompt (text-to-image) or edits existing
 * image(s) when `inputImages` are provided (image-to-image).
 */
export async function generateOrEditImage({
  prompt,
  inputImages = [],
  signal,
}: {
  prompt: string;
  inputImages?: ImageAttachment[];
  signal?: AbortSignal;
}): Promise<GeneratedImageResult> {
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  for (const img of inputImages) {
    const parsed = parseDataUrl(img.dataUrl);
    if (parsed) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType || parsed.mimeType,
          data: parsed.data,
        },
      });
    }
  }

  const effectivePrompt =
    prompt.trim() ||
    (inputImages.length > 0
      ? "Enhance and refine this image."
      : "Generate a creative high-quality image.");
  parts.push({ text: effectivePrompt });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiImageModel,
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
        },
      }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    throw toFriendlyAiError(error);
  }

  let payload: GeminiImageResponse;
  try {
    payload = (await response.json()) as GeminiImageResponse;
  } catch (error) {
    throw new ApiError(
      "Invalid response received from the image generation service.",
      error instanceof Error ? error.message : String(error),
      StatusCodes.BAD_GATEWAY,
    );
  }

  if (!response.ok || payload.error) {
    const errMsg = payload.error?.message || `HTTP ${response.status}`;
    const errObj = Object.assign(new Error(errMsg), { status: response.status });
    throw toFriendlyAiError(errObj);
  }

  const candidate = payload.candidates?.[0];
  const responseParts = candidate?.content?.parts ?? [];
  const textParts: string[] = [];
  const generatedImages: ImageAttachment[] = [];

  for (let i = 0; i < responseParts.length; i++) {
    const part = responseParts[i]!;
    if (typeof part.text === "string" && part.text.trim()) {
      textParts.push(part.text.trim());
    } else if (part.inlineData?.data) {
      const mimeType = part.inlineData.mimeType || "image/png";
      const ext = extensionFromMime(mimeType);
      generatedImages.push({
        dataUrl: `data:${mimeType};base64,${part.inlineData.data}`,
        mimeType,
        name: `cove-image-${Date.now()}-${generatedImages.length + 1}.${ext}`,
      });
    }
  }

  if (generatedImages.length === 0) {
    const reason = candidate?.finishReason;
    if (reason === "SAFETY" || reason === "IMAGE_SAFETY") {
      throw new ApiError(
        "The image request was blocked by safety filters. Please try a different prompt.",
        reason,
        StatusCodes.BAD_REQUEST,
      );
    }
    if (textParts.length > 0) {
      return {
        text: textParts.join("\n\n"),
        images: [],
        totalTokens: payload.usageMetadata?.totalTokenCount ?? 0,
      };
    }
    throw new ApiError(
      "No image was returned by the model. Please try rephrasing your prompt.",
      reason ?? "EMPTY_IMAGE_RESPONSE",
      StatusCodes.BAD_GATEWAY,
    );
  }

  const defaultCaption =
    inputImages.length > 0
      ? "Here is your edited image:"
      : "Here is your generated image:";

  return {
    text: textParts.join("\n\n") || defaultCaption,
    images: generatedImages,
    totalTokens:
      payload.usageMetadata?.totalTokenCount ??
      Math.max(250, Math.ceil(effectivePrompt.length / 4) + 250),
  };
}
