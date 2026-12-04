import request from "supertest";
import { Types } from "mongoose";
import { app } from "../../app/app.js";
import { env } from "../../config/env.js";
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

function extractCookie(setCookie: string[] | undefined, cookieName: string): string {
  if (!setCookie) return "";
  for (const header of setCookie) {
    const match = header.match(new RegExp(`^${cookieName}=([^;]+)`));
    if (match?.[1]) return match[1];
  }
  return "";
}

async function registerSession(email: string, name = "Session User") {
  const reg = await request(app)
    .post("/api/v1/auth/register")
    .set("User-Agent", "CoveTestBrowser/1.0")
    .send({
      name,
      email,
      password: "password123",
    });
  expect(reg.statusCode).toBe(201);

  return {
    accessToken: reg.body.accessToken as string,
    refreshToken: extractCookie(
      reg.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    ),
    userId: reg.body.user.id as string,
  };
}

describe("session management & revocation", () => {
  test("GET /api/v1/auth/profile returns user and active sessions with isCurrent flag", async () => {
    const first = await registerSession("alice@example.com", "Alice");
    const secondLogin = await request(app)
      .post("/api/v1/auth/login")
      .set("User-Agent", "SecondDevice/2.0")
      .send({ email: "alice@example.com", password: "password123" });
    expect(secondLogin.statusCode).toBe(200);

    const secondRefresh = extractCookie(
      secondLogin.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    );

    const profileRes = await request(app)
      .get("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${first.accessToken}`)
      .set("Cookie", [`${env.refreshCookieName}=${secondRefresh}`]);

    expect(profileRes.statusCode).toBe(200);
    expect(profileRes.body.user.email).toBe("alice@example.com");
    expect(profileRes.body.sessions).toHaveLength(2);
    const currentCount = profileRes.body.sessions.filter(
      (s: { isCurrent: boolean }) => s.isCurrent,
    ).length;
    expect(currentCount).toBe(1);
  });

  test("POST /api/v1/auth/refresh rotates refresh token and rejects reuse of old token", async () => {
    const session = await registerSession("rotate@example.com");

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${session.refreshToken}`]);

    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).toBeTruthy();
    expect(refreshRes.body.refreshToken).not.toBe(session.refreshToken);

    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${session.refreshToken}`]);

    expect(replayRes.statusCode).toBe(401);
  });

  test("DELETE /api/v1/auth/sessions/:sessionId revokes a specific session and isolates users", async () => {
    const first = await registerSession("owner@example.com", "Owner");
    const secondLogin = await request(app).post("/api/v1/auth/login").send({
      email: "owner@example.com",
      password: "password123",
    });
    const secondRefresh = extractCookie(
      secondLogin.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    );

    const otherUser = await registerSession("intruder@example.com", "Intruder");

    const profileRes = await request(app)
      .get("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${first.accessToken}`)
      .set("Cookie", [`${env.refreshCookieName}=${first.refreshToken}`]);

    const otherSession = profileRes.body.sessions.find(
      (s: { isCurrent: boolean }) => !s.isCurrent,
    );
    expect(otherSession?.id).toBeTruthy();

    // Another user cannot revoke owner's session
    const forbiddenDelete = await request(app)
      .delete(`/api/v1/auth/sessions/${otherSession.id}`)
      .set("Authorization", `Bearer ${otherUser.accessToken}`);
    expect(forbiddenDelete.statusCode).toBe(404);

    // Invalid sessionId returns 404
    const invalidDelete = await request(app)
      .delete("/api/v1/auth/sessions/not-an-object-id")
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(invalidDelete.statusCode).toBe(404);

    // Unknown valid ObjectId returns 404
    const missingDelete = await request(app)
      .delete(`/api/v1/auth/sessions/${new Types.ObjectId().toString()}`)
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(missingDelete.statusCode).toBe(404);

    // Owner revokes their secondary session
    const revokeRes = await request(app)
      .delete(`/api/v1/auth/sessions/${otherSession.id}`)
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.body.sessionId).toBe(otherSession.id);

    // Revoked session can no longer refresh
    const revokedRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${secondRefresh}`]);
    expect(revokedRefresh.statusCode).toBe(401);

    // Owner's first session remains active
    const stillValid = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${first.refreshToken}`]);
    expect(stillValid.statusCode).toBe(200);
  });

  test("POST /api/v1/auth/logout and /logout-all revoke sessions cleanly", async () => {
    const first = await registerSession("logoutall@example.com");
    const secondLogin = await request(app).post("/api/v1/auth/login").send({
      email: "logoutall@example.com",
      password: "password123",
    });
    const secondRefresh = extractCookie(
      secondLogin.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    );

    const logoutAllRes = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(logoutAllRes.statusCode).toBe(200);

    const profileAfter = await request(app)
      .get("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${first.accessToken}`);
    expect(profileAfter.statusCode).toBe(200);
    expect(profileAfter.body.sessions).toHaveLength(0);

    const firstRefreshAfter = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${first.refreshToken}`]);
    const secondRefreshAfter = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${secondRefresh}`]);
    expect(firstRefreshAfter.statusCode).toBe(401);
    expect(secondRefreshAfter.statusCode).toBe(401);

    // Single logout clears session too
    const thirdLogin = await request(app).post("/api/v1/auth/login").send({
      email: "logoutall@example.com",
      password: "password123",
    });
    const thirdRefresh = extractCookie(
      thirdLogin.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    );
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", [`${env.refreshCookieName}=${thirdRefresh}`]);
    expect(logoutRes.statusCode).toBe(200);

    const afterSingleLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${thirdRefresh}`]);
    expect(afterSingleLogout.statusCode).toBe(401);
  });
});
