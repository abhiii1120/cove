import request from "supertest";
import { jest } from "@jest/globals";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { AIMessage, AIMessageChunk } from "@langchain/core/messages";
import { ChatGenerationChunk } from "@langchain/core/outputs";
import { app } from "../../app/app.js";
import { conversationDao } from "../../dao/conversation.dao.js";
import { messageDao } from "../../dao/message.dao.js";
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

async function createAuthUser(email: string) {
  const reg = await request(app).post("/api/v1/auth/register").send({
    name: "Stream User",
    email,
    password: "password123",
  });
  expect(reg.statusCode).toBe(201);
  return {
    userId: reg.body.user.id as string,
    accessToken: reg.body.accessToken as string,
  };
}

describe("chat SSE streaming & regeneration", () => {
  test("POST /api/v1/chat/conversation streams SSE tokens, emits title event, and persists messages", async () => {
    const user = await createAuthUser("sse-user@example.com");

    jest
      .spyOn(
        ChatGoogleGenerativeAI.prototype as unknown as {
          _streamResponseChunks: () => AsyncGenerator<ChatGenerationChunk>;
        },
        "_streamResponseChunks",
      )
      .mockImplementation(async function* () {
        yield new ChatGenerationChunk({
          text: "Hello ",
          message: new AIMessageChunk("Hello "),
        });
        yield new ChatGenerationChunk({
          text: "from Cove!",
          message: new AIMessageChunk("from Cove!"),
        });
      });

    jest
      .spyOn(ChatGoogleGenerativeAI.prototype, "_generate")
      .mockResolvedValue({
        generations: [
          {
            text: JSON.stringify({ title: "Greeting Chat" }),
            message: new AIMessage({
              content: JSON.stringify({ title: "Greeting Chat" }),
            }),
          },
        ],
      });

    const res = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ message: "Say hello to me" });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    const conversationId = res.headers["x-conversation-id"] as string;
    expect(conversationId).toBeTruthy();

    expect(res.text).toContain('data: "Hello "');
    expect(res.text).toContain('data: "from Cove!"');
    expect(res.text).toContain("event: title");
    expect(res.text).toContain("Greeting Chat");

    const savedMessages = await messageDao.findMessagesByConversation(conversationId);
    expect(savedMessages).toHaveLength(2);
    expect(savedMessages[0]?.author).toBe("user");
    expect(savedMessages[0]?.content).toBe("Say hello to me");
    expect(savedMessages[1]?.author).toBe("ai");
    expect(savedMessages[1]?.content).toBe("Hello from Cove!");
  });

  test("POST /api/v1/chat/conversation with regenerate replaces trailing assistant message", async () => {
    const user = await createAuthUser("regen-user@example.com");
    const conv = await conversationDao.createConversation({
      userId: user.userId,
      title: "Regen Chat",
    });
    const convId = conv._id.toString();

    await messageDao.createMessage({
      conversation: convId,
      author: "user",
      content: "Explain closures briefly",
    });
    await messageDao.createMessage({
      conversation: convId,
      author: "ai",
      content: "Old answer",
      toolCalls: [],
    });

    jest
      .spyOn(
        ChatGoogleGenerativeAI.prototype as unknown as {
          _streamResponseChunks: () => AsyncGenerator<ChatGenerationChunk>;
        },
        "_streamResponseChunks",
      )
      .mockImplementation(async function* () {
        yield new ChatGenerationChunk({
          text: "Regenerated answer",
          message: new AIMessageChunk("Regenerated answer"),
        });
      });

    const res = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ conversationId: convId, regenerate: true });

    expect(res.statusCode).toBe(200);
    expect(res.text).toContain('data: "Regenerated answer"');

    const saved = await messageDao.findMessagesByConversation(convId);
    expect(saved).toHaveLength(2);
    expect(saved[0]?.content).toBe("Explain closures briefly");
    expect(saved[1]?.content).toBe("Regenerated answer");
  });

  test("POST /api/v1/chat/conversation emits SSE error event cleanly when model stream fails", async () => {
    const user = await createAuthUser("sse-err@example.com");
    const conv = await conversationDao.createConversation({
      userId: user.userId,
      title: "Error Chat",
    });

    jest
      .spyOn(
        ChatGoogleGenerativeAI.prototype as unknown as {
          _streamResponseChunks: () => AsyncGenerator<ChatGenerationChunk>;
        },
        "_streamResponseChunks",
      )
      .mockImplementation(async function* () {
        throw new Error("[GoogleGenerativeAI Error]: Failed to parse stream");
      });

    const res = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({ conversationId: conv._id.toString(), message: "Trigger error" });

    expect(res.statusCode).toBe(200);
    expect(res.text).toContain("event: error");
    expect(res.text).toContain(
      "The AI response stream was interrupted. Please try again.",
    );
  });
});
