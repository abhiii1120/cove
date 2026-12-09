import request from "supertest";
import { jest } from "@jest/globals";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { AIMessage } from "@langchain/core/messages";
import { app } from "../../app/app.js";
import { messageDao } from "../../dao/message.dao.js";
import { detectImageIntent } from "../../services/image.service.js";
import { detectPdfIntent } from "../../services/pdf.service.js";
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
    name: "Media User",
    email,
    password: "password123",
  });
  expect(reg.statusCode).toBe(201);
  return {
    userId: reg.body.user.id as string,
    accessToken: reg.body.accessToken as string,
  };
}

describe("intent detection helpers", () => {
  test("detectImageIntent identifies text-to-image and image-to-image prompts", () => {
    expect(detectImageIntent("generate an image of a sunset", false)).toBe(true);
    expect(detectImageIntent("draw a futuristic city", false)).toBe(true);
    expect(detectImageIntent("make the background blue", true)).toBe(true);
    expect(detectImageIntent("make a pdf of this", false)).toBe(false);
    expect(detectImageIntent("explain react hooks", false)).toBe(false);
  });

  test("detectPdfIntent identifies PDF creation and export prompts", () => {
    expect(detectPdfIntent("make a pdf of it")).toBe(true);
    expect(detectPdfIntent("export this response as a PDF")).toBe(true);
    expect(detectPdfIntent("create a pdf report about TypeScript")).toBe(true);
    expect(detectPdfIntent("generate an image of a cat")).toBe(false);
  });
});

describe("image generation & editing + PDF generation endpoints", () => {
  test("POST /api/v1/chat/conversation generates an image via text-to-image and persists it", async () => {
    const user = await createAuthUser("img-gen@example.com");

    jest
      .spyOn(ChatGoogleGenerativeAI.prototype, "_generate")
      .mockResolvedValue({
        generations: [
          {
            text: JSON.stringify({ title: "Mountain Sunset" }),
            message: new AIMessage({
              content: JSON.stringify({ title: "Mountain Sunset" }),
            }),
          },
        ],
      });

    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: "Here is your mountain sunset!" },
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                  },
                },
              ],
            },
          },
        ],
        usageMetadata: { totalTokenCount: 300 },
      }),
    } as Response);

    const res = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        message: "A serene mountain sunset",
        generateImage: true,
      });

    expect(res.statusCode).toBe(200);
    const imageFetchCalls = fetchSpy.mock.calls.filter(([url]) =>
      String(url).includes("generativelanguage.googleapis.com"),
    );
    expect(imageFetchCalls).toHaveLength(1);
    expect(res.text).toContain("Here is your mountain sunset!");
    expect(res.text).toContain("event: images");

    const convId = res.headers["x-conversation-id"] as string;
    const saved = await messageDao.findMessagesByConversation(convId);
    expect(saved).toHaveLength(2);
    expect(saved[1]?.images).toHaveLength(1);
    expect(saved[1]?.images?.[0]?.dataUrl).toContain("data:image/png;base64,");
  });

  test("POST /api/v1/chat/conversation creates a PDF attachment and POST /api/v1/chat/pdf returns PDF binary", async () => {
    const user = await createAuthUser("pdf-gen@example.com");

    jest
      .spyOn(ChatGoogleGenerativeAI.prototype, "_generate")
      .mockResolvedValue({
        generations: [
          {
            text: JSON.stringify({
              title: "React Hooks Guide",
              summary: "I have created the React Hooks Guide PDF for you.",
              documentContent:
                "# React Hooks Guide\n\n- useState manages local state.\n- useEffect handles side effects.",
            }),
            message: new AIMessage({
              content: JSON.stringify({
                title: "React Hooks Guide",
                summary: "I have created the React Hooks Guide PDF for you.",
                documentContent:
                  "# React Hooks Guide\n\n- useState manages local state.\n- useEffect handles side effects.",
              }),
            }),
          },
        ],
      });

    const chatRes = await request(app)
      .post("/api/v1/chat/conversation")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        message: "make a pdf of React hooks",
        generatePdf: true,
      });

    expect(chatRes.statusCode).toBe(200);
    expect(chatRes.text).toContain("event: pdf");
    expect(chatRes.text).toContain("React_Hooks_Guide.pdf");

    const pdfRes = await request(app)
      .post("/api/v1/chat/pdf")
      .set("Authorization", `Bearer ${user.accessToken}`)
      .send({
        title: "React Hooks Guide",
        content: "# React Hooks Guide\n\n- useState manages local state.",
      });

    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.headers["content-disposition"]).toContain(
      "React_Hooks_Guide.pdf",
    );
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
    expect(pdfRes.body.subarray(0, 4).toString()).toBe("%PDF");
  });
});
