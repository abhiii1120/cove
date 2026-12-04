import request from "supertest";
import { jest } from "@jest/globals";
import { Types } from "mongoose";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { app } from "../../app/app.js";
import { conversationDao } from "../../dao/conversation.dao.js";
import { conversationModel } from "../../models/conversation.model.js";
import { documentModel } from "../../models/document.model.js";
import { documentChunkModel } from "../../models/documentChunk.model.js";
import {
  indexConversationDocument,
  isSupportedDocumentFile,
  retrieveRelevantChunks,
} from "../../services/rag.service.js";
import { clearTestDB, connectTestDB, disconnectTestDB } from "../setup.js";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

async function createAuthUser(email: string, name = "RAG User") {
  const reg = await request(app).post("/api/v1/auth/register").send({
    name,
    email,
    password: "password123",
  });
  expect(reg.statusCode).toBe(201);

  return {
    userId: reg.body.user.id as string,
    accessToken: reg.body.accessToken as string,
  };
}

describe("RAG chunking, retrieval, and document endpoints", () => {
  test("isSupportedDocumentFile validates supported and unsupported file types", () => {
    expect(isSupportedDocumentFile("application/pdf", "guide.pdf")).toBe(true);
    expect(isSupportedDocumentFile("text/plain", "notes.txt")).toBe(true);
    expect(isSupportedDocumentFile("application/octet-stream", "README.md")).toBe(
      true,
    );
    expect(isSupportedDocumentFile("application/octet-stream", "app.ts")).toBe(
      true,
    );
    expect(isSupportedDocumentFile("application/json", "config")).toBe(true);
    expect(isSupportedDocumentFile("application/octet-stream", "malware.exe")).toBe(
      false,
    );
    expect(isSupportedDocumentFile("application/zip", "archive.zip")).toBe(
      false,
    );
  });

  test("indexConversationDocument splits large text into overlapping chunks and persists vectors", async () => {
    const user = await createAuthUser("chunking@example.com");
    const conv = await conversationDao.createConversation({
      userId: user.userId,
      title: "Chunking Test",
    });

    const embedDocsSpy = jest
      .spyOn(GoogleGenerativeAIEmbeddings.prototype, "embedDocuments")
      .mockImplementation(async (texts: string[]) =>
        texts.map((_, idx) => [idx + 1, 1, 0]),
      );

    // > 1500 chars so CHUNK_SIZE = 1000 produces at least 2 overlapping chunks
    const sentence =
      "Distributed caching improves read throughput across regional database replicas. ";
    const largeText = sentence.repeat(24);
    const buffer = Buffer.from(largeText, "utf-8");

    const result = await indexConversationDocument({
      userId: user.userId,
      conversationId: conv._id.toString(),
      fileName: "architecture.md",
      mimeType: "text/markdown",
      fileSize: buffer.length,
      buffer,
    });

    expect(embedDocsSpy).toHaveBeenCalledTimes(1);
    expect(result.fileName).toBe("architecture.md");
    expect(result.chunkCount).toBeGreaterThanOrEqual(2);

    const savedChunks = await documentChunkModel
      .find({ document: result.id })
      .sort({ chunkIndex: 1 })
      .lean();
    expect(savedChunks).toHaveLength(result.chunkCount);
    expect(savedChunks.map((c) => c.chunkIndex)).toEqual(
      Array.from({ length: result.chunkCount }, (_, i) => i),
    );
    expect(savedChunks[0]?.content.length).toBeLessThanOrEqual(1000);
  });

  test("retrieveRelevantChunks ranks chunks by cosine similarity, respects topK, and enforces isolation", async () => {
    const owner = await createAuthUser("retrieve-owner@example.com");
    const other = await createAuthUser("retrieve-other@example.com");
    const conv = await conversationDao.createConversation({
      userId: owner.userId,
      title: "Retrieval Test",
    });
    const convId = conv._id.toString();

    const paragraphA = "Redis Sentinel handles automatic failover. ".repeat(6);
    const paragraphB = "MongoDB stores vectorized document chunks cleanly.";

    jest
      .spyOn(GoogleGenerativeAIEmbeddings.prototype, "embedDocuments")
      .mockResolvedValueOnce([[1, 0, 0]])
      .mockResolvedValueOnce([[0, 1, 0]]);

    await indexConversationDocument({
      userId: owner.userId,
      conversationId: convId,
      fileName: "redis.txt",
      mimeType: "text/plain",
      fileSize: paragraphA.length,
      buffer: Buffer.from(paragraphA, "utf-8"),
    });

    await indexConversationDocument({
      userId: owner.userId,
      conversationId: convId,
      fileName: "mongodb.txt",
      mimeType: "text/plain",
      fileSize: paragraphB.length,
      buffer: Buffer.from(paragraphB, "utf-8"),
    });

    // Query vector matches paragraphB ([0, 1, 0]) closer than paragraphA ([1, 0, 0])
    jest
      .spyOn(GoogleGenerativeAIEmbeddings.prototype, "embedQuery")
      .mockResolvedValueOnce([0.1, 0.99, 0]);

    const ranked = await retrieveRelevantChunks({
      conversationId: convId,
      userId: owner.userId,
      query: "How does MongoDB store document chunks?",
      topK: 1,
    });

    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.fileName).toBe("mongodb.txt");
    expect(ranked[0]?.score).toBeGreaterThan(0.9);
    expect(ranked[0]?.content).toContain("MongoDB");

    // Different user gets empty results
    const isolated = await retrieveRelevantChunks({
      conversationId: convId,
      userId: other.userId,
      query: "MongoDB",
    });
    expect(isolated).toEqual([]);

    // Gracefully returns [] if query embedding throws
    jest
      .spyOn(GoogleGenerativeAIEmbeddings.prototype, "embedQuery")
      .mockRejectedValueOnce(new Error("Embedding quota exceeded"));

    const failedQuery = await retrieveRelevantChunks({
      conversationId: convId,
      userId: owner.userId,
      query: "MongoDB",
    });
    expect(failedQuery).toEqual([]);
  });

  test("POST /api/v1/chat/documents and DELETE /api/v1/chat/documents/:documentId manage document lifecycle", async () => {
    const owner = await createAuthUser("doc-api-owner@example.com");
    const other = await createAuthUser("doc-api-other@example.com");

    jest
      .spyOn(GoogleGenerativeAIEmbeddings.prototype, "embedDocuments")
      .mockResolvedValue([[0.5, 0.5, 0.707]]);

    // Upload without conversationId auto-creates conversation
    const uploadRes = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .attach("file", Buffer.from("Project roadmap Q4 notes", "utf-8"), {
        filename: "roadmap-notes.txt",
        contentType: "text/plain",
      });

    expect(uploadRes.statusCode).toBe(201);
    expect(uploadRes.body.conversationId).toBeTruthy();
    expect(uploadRes.body.title).toBe("roadmap-notes");
    expect(uploadRes.body.document.fileName).toBe("roadmap-notes.txt");
    expect(uploadRes.body.document.chunkCount).toBe(1);

    const createdConvId = uploadRes.body.conversationId as string;
    const docId = uploadRes.body.document.id as string;

    // Empty file upload cleans up auto-created conversation
    const convCountBeforeEmpty = await conversationModel.countDocuments({
      user: owner.userId,
    });
    const emptyUpload = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .attach("file", Buffer.from("   ", "utf-8"), {
        filename: "blank.txt",
        contentType: "text/plain",
      });
    expect(emptyUpload.statusCode).toBe(400);
    const convCountAfterEmpty = await conversationModel.countDocuments({
      user: owner.userId,
    });
    expect(convCountAfterEmpty).toBe(convCountBeforeEmpty);

    // Unsupported file type returns 400
    const badTypeUpload = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .field("conversationId", createdConvId)
      .attach("file", Buffer.from("binary", "utf-8"), {
        filename: "program.exe",
        contentType: "application/octet-stream",
      });
    expect(badTypeUpload.statusCode).toBe(400);

    // Missing file returns 400
    const noFileUpload = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(noFileUpload.statusCode).toBe(400);

    // Invalid conversationId returns 400; another user's conversation returns 404
    const badConvUpload = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .field("conversationId", "not-valid-id")
      .attach("file", Buffer.from("hello", "utf-8"), {
        filename: "a.txt",
        contentType: "text/plain",
      });
    expect(badConvUpload.statusCode).toBe(400);

    const otherConvUpload = await request(app)
      .post("/api/v1/chat/documents")
      .set("Authorization", `Bearer ${other.accessToken}`)
      .field("conversationId", createdConvId)
      .attach("file", Buffer.from("hello", "utf-8"), {
        filename: "a.txt",
        contentType: "text/plain",
      });
    expect(otherConvUpload.statusCode).toBe(404);

    // Other user cannot delete owner's document
    const otherDeleteDoc = await request(app)
      .delete(`/api/v1/chat/documents/${docId}`)
      .set("Authorization", `Bearer ${other.accessToken}`);
    expect(otherDeleteDoc.statusCode).toBe(404);

    // Owner deletes document and chunks
    const deleteDoc = await request(app)
      .delete(`/api/v1/chat/documents/${docId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(deleteDoc.statusCode).toBe(200);
    expect(deleteDoc.body.documentId).toBe(docId);

    expect(await documentModel.countDocuments({ _id: docId })).toBe(0);
    expect(await documentChunkModel.countDocuments({ document: docId })).toBe(0);

    // Deleting unknown ObjectId returns 404
    const missingDeleteDoc = await request(app)
      .delete(`/api/v1/chat/documents/${new Types.ObjectId().toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(missingDeleteDoc.statusCode).toBe(404);
  });
});
