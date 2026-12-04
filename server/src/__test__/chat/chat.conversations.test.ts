import request from "supertest";
import { Types } from "mongoose";
import { app } from "../../app/app.js";
import { conversationDao } from "../../dao/conversation.dao.js";
import { messageDao } from "../../dao/message.dao.js";
import { documentDao } from "../../dao/document.dao.js";
import { messageModel } from "../../models/message.model.js";
import { documentModel } from "../../models/document.model.js";
import { documentChunkModel } from "../../models/documentChunk.model.js";
import { clearTestDB, connectTestDB, disconnectTestDB } from "../setup.js";

const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

async function createAuthUser(email: string, name = "Chat User") {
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

describe("conversation CRUD & chat validations", () => {
  test("rejects unauthenticated access to conversation routes", async () => {
    const fakeId = new Types.ObjectId().toString();

    const listRes = await request(app).get("/api/v1/chat/conversations");
    const getRes = await request(app).get(`/api/v1/chat/conversations/${fakeId}`);
    const patchRes = await request(app)
      .patch(`/api/v1/chat/conversations/${fakeId}`)
      .send({ title: "Updated" });
    const delRes = await request(app).delete(`/api/v1/chat/conversations/${fakeId}`);
    const postRes = await request(app)
      .post("/api/v1/chat/conversation")
      .send({ message: "hi" });

    expect(listRes.statusCode).toBe(401);
    expect(getRes.statusCode).toBe(401);
    expect(patchRes.statusCode).toBe(401);
    expect(delRes.statusCode).toBe(401);
    expect(postRes.statusCode).toBe(401);
  });

  test("lists and gets user conversations while filtering internal tool messages and isolating users", async () => {
    const owner = await createAuthUser("owner-chat@example.com", "Owner");
    const other = await createAuthUser("other-chat@example.com", "Other");

    const conv1 = await conversationDao.createConversation({
      userId: owner.userId,
      title: "First Chat",
    });
    const conv2 = await conversationDao.createConversation({
      userId: owner.userId,
      title: "Second Chat",
    });
    const otherConv = await conversationDao.createConversation({
      userId: other.userId,
      title: "Other Chat",
    });

    await messageDao.createMessage({
      conversation: conv1._id.toString(),
      author: "user",
      content: "What is the weather?",
    });
    await messageDao.createMessage({
      conversation: conv1._id.toString(),
      author: "ai",
      content: "no content",
      toolCalls: [{ id: "tc-1", name: "getWebResult", arguments: { query: "weather" } }],
    });
    await messageDao.createMessage({
      conversation: conv1._id.toString(),
      author: "tool",
      content: "Sunny 24C",
      toolCallId: "tc-1",
    });
    await messageDao.createMessage({
      conversation: conv1._id.toString(),
      author: "ai",
      content: "It is sunny and 24C.",
      toolCalls: [],
    });

    // List conversations returns only owner's conversations
    const listRes = await request(app)
      .get("/api/v1/chat/conversations")
      .set("Authorization", `Bearer ${owner.accessToken}`);

    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.conversations).toHaveLength(2);
    const titles = listRes.body.conversations.map((c: { title: string }) => c.title);
    expect(titles).toContain("First Chat");
    expect(titles).toContain("Second Chat");
    expect(titles).not.toContain("Other Chat");

    // Get conversation details filters out internal tool & intermediate tool-call AI stubs
    const getRes = await request(app)
      .get(`/api/v1/chat/conversations/${conv1._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);

    expect(getRes.statusCode).toBe(200);
    expect(getRes.body.conversation.title).toBe("First Chat");
    expect(getRes.body.conversation.messages).toHaveLength(2);
    expect(
      getRes.body.conversation.messages.map((m: { content: string }) => m.content),
    ).toEqual(["What is the weather?", "It is sunny and 24C."]);

    // Cross-user isolation & invalid ID
    const forbiddenGet = await request(app)
      .get(`/api/v1/chat/conversations/${otherConv._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(forbiddenGet.statusCode).toBe(404);

    const invalidGet = await request(app)
      .get("/api/v1/chat/conversations/bad-id")
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(invalidGet.statusCode).toBe(400);

    // Ensure conv2 exists cleanly
    const conv2Res = await request(app)
      .get(`/api/v1/chat/conversations/${conv2._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(conv2Res.statusCode).toBe(200);
  });

  test("renames conversation with validation and ownership checks", async () => {
    const owner = await createAuthUser("rename-owner@example.com");
    const other = await createAuthUser("rename-other@example.com");

    const conv = await conversationDao.createConversation({
      userId: owner.userId,
      title: "Old Title",
    });

    const renameRes = await request(app)
      .patch(`/api/v1/chat/conversations/${conv._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ title: "  Renamed Conversation  " });

    expect(renameRes.statusCode).toBe(200);
    expect(renameRes.body.conversation.title).toBe("Renamed Conversation");

    // Empty or over-80-char titles fail validation
    const emptyTitle = await request(app)
      .patch(`/api/v1/chat/conversations/${conv._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ title: "   " });
    expect(emptyTitle.statusCode).toBe(400);

    const longTitle = await request(app)
      .patch(`/api/v1/chat/conversations/${conv._id.toString()}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ title: "x".repeat(81) });
    expect(longTitle.statusCode).toBe(400);

    // Another user cannot rename it
    const otherRename = await request(app)
      .patch(`/api/v1/chat/conversations/${conv._id.toString()}`)
      .set("Authorization", `Bearer ${other.accessToken}`)
      .send({ title: "Hijacked" });
    expect(otherRename.statusCode).toBe(404);
  });

  test("deletes conversation and cascades to messages, documents, and chunks", async () => {
    const owner = await createAuthUser("delete-owner@example.com");
    const other = await createAuthUser("delete-other@example.com");

    const conv = await conversationDao.createConversation({
      userId: owner.userId,
      title: "Delete Me",
    });
    const convId = conv._id.toString();

    await messageDao.createMessage({
      conversation: convId,
      author: "user",
      content: "Hello",
    });

    const doc = await documentDao.createDocument({
      userId: owner.userId,
      conversationId: convId,
      fileName: "notes.txt",
      mimeType: "text/plain",
      fileSize: 20,
      chunkCount: 1,
      pageCount: null,
    });

    await documentDao.insertChunks([
      {
        user: owner.userId,
        conversation: convId,
        document: doc._id.toString(),
        fileName: "notes.txt",
        chunkIndex: 0,
        pageNumber: null,
        content: "Sample chunk content",
        embedding: [0.1, 0.2, 0.3],
      },
    ]);

    // Other user cannot delete
    const otherDelete = await request(app)
      .delete(`/api/v1/chat/conversations/${convId}`)
      .set("Authorization", `Bearer ${other.accessToken}`);
    expect(otherDelete.statusCode).toBe(404);

    // Owner deletes conversation
    const delRes = await request(app)
      .delete(`/api/v1/chat/conversations/${convId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.conversationId).toBe(convId);

    expect(await messageModel.countDocuments({ conversation: convId })).toBe(0);
    expect(await documentModel.countDocuments({ conversation: convId })).toBe(0);
    expect(
      await documentChunkModel.countDocuments({ conversation: convId }),
    ).toBe(0);

    // Second delete returns 404
    const secondDelete = await request(app)
      .delete(`/api/v1/chat/conversations/${convId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    expect(secondDelete.statusCode).toBe(404);
  });

  test("validates POST /api/v1/chat/conversation payloads, image limits, and regenerate errors", async () => {
    const user = await createAuthUser("validate-chat@example.com");

    // Empty message & no images
    const emptyRes = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ message: "   " });
    expect(emptyRes.statusCode).toBe(400);

    // More than 3 images rejected
    const tooManyImages = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        message: "Check these",
        images: [
          { dataUrl: SAMPLE_PNG_DATA_URL, mimeType: "image/png" },
          { dataUrl: SAMPLE_PNG_DATA_URL, mimeType: "image/png" },
          { dataUrl: SAMPLE_PNG_DATA_URL, mimeType: "image/png" },
          { dataUrl: SAMPLE_PNG_DATA_URL, mimeType: "image/png" },
        ],
      });
    expect(tooManyImages.statusCode).toBe(400);

    // Invalid image data URL rejected
    const badImage = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        message: "Check this",
        images: [{ dataUrl: "https://example.com/a.png", mimeType: "image/png" }],
      });
    expect(badImage.statusCode).toBe(400);

    // Regenerate without conversationId rejected
    const missingConvRegen = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ regenerate: true });
    expect(missingConvRegen.statusCode).toBe(400);

    // Non-existent conversationId returns 404
    const missingConv = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        conversationId: new Types.ObjectId().toString(),
        message: "Hello",
      });
    expect(missingConv.statusCode).toBe(404);
  });
});
