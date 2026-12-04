import request from "supertest";
import { Types } from "mongoose";
import { app } from "../../app/app.js";
import { clearTestDB, connectTestDB, disconnectTestDB } from "../setup.js";

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

async function createAuthUser(email: string, name = "Memory User") {
  const reg = await request(app).post("/api/v1/auth/register").send({
    name,
    email,
    password: "password123",
  });
  expect(reg.statusCode).toBe(201);
  return reg.body.accessToken as string;
}

describe("user memory endpoints", () => {
  test("requires authentication on all memory routes", async () => {
    const fakeId = new Types.ObjectId().toString();

    expect((await request(app).get("/api/v1/auth/memory")).statusCode).toBe(401);
    expect(
      (
        await request(app)
          .post("/api/v1/auth/memory")
          .send({ content: "Prefers TypeScript" })
      ).statusCode,
    ).toBe(401);
    expect(
      (await request(app).delete(`/api/v1/auth/memory/${fakeId}`)).statusCode,
    ).toBe(401);
    expect((await request(app).delete("/api/v1/auth/memory")).statusCode).toBe(
      401,
    );
  });

  test("adds, deduplicates, lists, deletes single fact, and clears all facts", async () => {
    const ownerToken = await createAuthUser("memory-owner@example.com");
    const otherToken = await createAuthUser("memory-other@example.com");

    // Validation: empty or > 300 chars rejected
    const emptyRes = await request(app)
      .post("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "   " });
    expect(emptyRes.statusCode).toBe(400);

    const tooLongRes = await request(app)
      .post("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "x".repeat(301) });
    expect(tooLongRes.statusCode).toBe(400);

    // Add fact with valid category
    const addRes = await request(app)
      .post("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "Works as a backend engineer", category: "identity" });
    expect(addRes.statusCode).toBe(201);
    expect(addRes.body.added).toBe(true);
    expect(addRes.body.fact.category).toBe("identity");

    // Duplicate fact returns 200 added: false
    const dupRes = await request(app)
      .post("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "Works as a backend engineer", category: "identity" });
    expect(dupRes.statusCode).toBe(200);
    expect(dupRes.body.added).toBe(false);

    // Unknown category falls back to "general"
    const fallbackRes = await request(app)
      .post("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "Prefers dark mode", category: "unknown-cat" });
    expect(fallbackRes.statusCode).toBe(201);
    expect(fallbackRes.body.fact.category).toBe("general");

    // List facts returns both for owner and 0 for other user
    const listOwner = await request(app)
      .get("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listOwner.statusCode).toBe(200);
    expect(listOwner.body.facts).toHaveLength(2);

    const listOther = await request(app)
      .get("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${otherToken}`);
    expect(listOther.statusCode).toBe(200);
    expect(listOther.body.facts).toHaveLength(0);

    const firstFactId = addRes.body.fact.id as string;

    // Cross-user delete returns 404
    const crossDelete = await request(app)
      .delete(`/api/v1/auth/memory/${firstFactId}`)
      .set("Authorization", `Bearer ${otherToken}`);
    expect(crossDelete.statusCode).toBe(404);

    // Owner deletes single fact
    const deleteOne = await request(app)
      .delete(`/api/v1/auth/memory/${firstFactId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(deleteOne.statusCode).toBe(200);
    expect(deleteOne.body.factId).toBe(firstFactId);

    const listAfterOne = await request(app)
      .get("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listAfterOne.body.facts).toHaveLength(1);

    // Clear all facts
    const clearAll = await request(app)
      .delete("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(clearAll.statusCode).toBe(200);

    const listAfterClear = await request(app)
      .get("/api/v1/auth/memory")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(listAfterClear.body.facts).toHaveLength(0);
  });
});
