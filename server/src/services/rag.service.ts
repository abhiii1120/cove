import path from "path";
import { TaskType } from "@google/generative-ai";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { extractText } from "unpdf";
import { env } from "../config/env.js";
import { documentDao } from "../dao/document.dao.js";
import type { DocumentSource } from "../types/chat.js";
import BadRequestError from "../utils/errors/badRequest.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const MAX_CHUNKS_PER_FILE = 200;

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".json",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".java",
  ".go",
  ".rs",
  ".html",
  ".css",
  ".yaml",
  ".yml",
  ".xml",
  ".sql",
  ".log",
]);

const documentEmbeddings = new GoogleGenerativeAIEmbeddings({
  model: EMBEDDING_MODEL,
  apiKey: env.geminiApiKey,
  outputDimensionality: EMBEDDING_DIMENSIONS,
  taskType: TaskType.RETRIEVAL_DOCUMENT,
});

const queryEmbeddings = new GoogleGenerativeAIEmbeddings({
  model: EMBEDDING_MODEL,
  apiKey: env.geminiApiKey,
  outputDimensionality: EMBEDDING_DIMENSIONS,
  taskType: TaskType.RETRIEVAL_QUERY,
});

export type RetrievedChunk = DocumentSource & {
  content: string;
};

type ExtractedPage = {
  text: string;
  pageNumber: number | null;
};

export function isSupportedDocumentFile(
  mimeType: string,
  fileName: string,
): boolean {
  const ext = path.extname(fileName).toLowerCase();
  if (mimeType === "application/pdf" || ext === ".pdf") return true;
  if (mimeType.startsWith("text/") || TEXT_EXTENSIONS.has(ext)) return true;
  if (
    mimeType === "application/json" ||
    mimeType === "application/javascript" ||
    mimeType === "application/xml"
  ) {
    return true;
  }
  return false;
}

async function extractPagesFromBuffer(
  buffer: Buffer,
  mimeType: string,
  fileName: string,
): Promise<{ pages: ExtractedPage[]; pageCount: number | null }> {
  const ext = path.extname(fileName).toLowerCase();
  const isPdf = mimeType === "application/pdf" || ext === ".pdf";

  if (isPdf) {
    let result: { totalPages: number; text: string[] };
    try {
      result = await extractText(new Uint8Array(buffer), {
        mergePages: false,
      });
    } catch {
      throw new BadRequestError(
        "Unable to read this PDF file. Please verify it is not corrupted or password-protected.",
      );
    }

    const pages: ExtractedPage[] = result.text
      .map((pageText, idx) => ({
        text: pageText.replace(/\s+/g, " ").trim(),
        pageNumber: idx + 1,
      }))
      .filter((page) => page.text.length > 0);

    if (!pages.length) {
      throw new BadRequestError(
        "No extractable text was found in this PDF (it may be a scanned image). Please upload a text-based PDF or text file.",
      );
    }

    return {
      pages,
      pageCount: result.totalPages || pages.length,
    };
  }

  const decoded = buffer.toString("utf-8").replace(/\r\n/g, "\n").trim();
  if (!decoded) {
    throw new BadRequestError("The uploaded file is empty.");
  }

  return {
    pages: [{ text: decoded, pageNumber: null }],
    pageCount: null,
  };
}

function splitTextIntoChunks(
  text: string,
  chunkSize: number,
  overlap: number,
): string[] {
  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);

    if (end < text.length) {
      const slice = text.slice(start, end);
      const lastBreak = Math.max(
        slice.lastIndexOf("\n\n"),
        slice.lastIndexOf(". "),
        slice.lastIndexOf(" "),
      );
      if (lastBreak > chunkSize * 0.5) {
        end = start + lastBreak + 1;
      }
    }

    const piece = text.slice(start, end).trim();
    if (piece) {
      chunks.push(piece);
    }

    if (end >= text.length) break;
    const nextStart = end - overlap;
    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}

function buildDocumentChunks(pages: ExtractedPage[]) {
  const result: { content: string; pageNumber: number | null; chunkIndex: number }[] =
    [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pieces = splitTextIntoChunks(page.text, CHUNK_SIZE, CHUNK_OVERLAP);
    for (const piece of pieces) {
      if (result.length >= MAX_CHUNKS_PER_FILE) {
        throw new BadRequestError(
          `This document exceeds the ${MAX_CHUNKS_PER_FILE}-chunk limit. Please upload a smaller file or split it into sections.`,
        );
      }
      result.push({
        content: piece,
        pageNumber: page.pageNumber,
        chunkIndex: chunkIndex++,
      });
    }
  }

  return result;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const valA = a[i] ?? 0;
    const valB = b[i] ?? 0;
    dot += valA * valB;
    normA += valA * valA;
    normB += valB * valB;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function indexConversationDocument(params: {
  userId: string;
  conversationId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  buffer: Buffer;
}) {
  if (!isSupportedDocumentFile(params.mimeType, params.fileName)) {
    throw new BadRequestError(
      "Unsupported file type. Please upload a PDF, TXT, Markdown, CSV, JSON, or code file.",
    );
  }

  const { pages, pageCount } = await extractPagesFromBuffer(
    params.buffer,
    params.mimeType,
    params.fileName,
  );
  const chunks = buildDocumentChunks(pages);

  let vectors: number[][];
  try {
    vectors = await documentEmbeddings.embedDocuments(
      chunks.map((chunk) => chunk.content),
    );
  } catch (error) {
    console.error("Failed to embed document chunks:", error);
    throw toFriendlyAiError(error);
  }

  const doc = await documentDao.createDocument({
    userId: params.userId,
    conversationId: params.conversationId,
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    chunkCount: chunks.length,
    pageCount,
  });

  await documentDao.insertChunks(
    chunks.map((chunk, idx) => ({
      user: params.userId,
      conversation: params.conversationId,
      document: doc._id.toString(),
      fileName: params.fileName,
      chunkIndex: chunk.chunkIndex,
      pageNumber: chunk.pageNumber,
      content: chunk.content,
      embedding: vectors[idx] ?? [],
    })),
  );

  return {
    id: doc._id.toString(),
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    chunkCount: doc.chunkCount,
    pageCount: doc.pageCount,
    createdAt: doc.createdAt,
  };
}

export async function retrieveRelevantChunks(params: {
  conversationId: string;
  userId: string;
  query: string;
  topK?: number;
}): Promise<RetrievedChunk[]> {
  const chunks = await documentDao.findChunksByConversation(
    params.conversationId,
    params.userId,
  );
  if (!chunks.length) return [];

  let queryVector: number[];
  try {
    queryVector = await queryEmbeddings.embedQuery(params.query);
  } catch (error) {
    console.error("Failed to embed retrieval query:", error);
    return [];
  }

  const topK = params.topK ?? 5;
  const scored = chunks
    .map((chunk) => {
      const score = cosineSimilarity(queryVector, chunk.embedding);
      const snippet =
        chunk.content.length > 180
          ? `${chunk.content.slice(0, 180).trim()}…`
          : chunk.content;
      return {
        documentId: chunk.document.toString(),
        fileName: chunk.fileName,
        pageNumber: chunk.pageNumber ?? null,
        chunkIndex: chunk.chunkIndex,
        score: Number(score.toFixed(3)),
        snippet,
        content: chunk.content,
      };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK);
}
