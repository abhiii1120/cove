import request from "supertest";
import { jest } from "@jest/globals";
import { app } from "../../app/app.js";
import { clearTestDB, connectTestDB, disconnectTestDB } from "../setup.js";
import { env } from "../../config/env.js";
import { userDao } from "../../dao/user.dao.js";

const originalEnv = {
  googleClientId: env.googleClientId,
  googleClientSecret: env.googleClientSecret,
  googleCallbackUrl: env.googleCallbackUrl,
  clientUrl: env.clientUrl,
};

const originalFetch = globalThis.fetch;

beforeAll(async () => {
  await connectTestDB();
});

beforeEach(() => {
  env.googleClientId = "test-google-client-id";
  env.googleClientSecret = "test-google-client-secret";
  env.googleCallbackUrl = "http://localhost:5173/api/v1/auth/google/callback";
  env.clientUrl = "http://localhost:5173";
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  Object.assign(env, originalEnv);
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function extractCookieValue(setCookieHeader: string[] | undefined, name: string) {
  if (!setCookieHeader) return "";
  for (const cookie of setCookieHeader) {
    const match = cookie.match(new RegExp(`^${name}=([^;]+)`));
    if (match?.[1]) return match[1];
  }
  return "";
}

describe("Google OAuth authentication", () => {
  test("GET /api/v1/auth/google redirects to Google with state cookie", async () => {
    const res = await request(app).get("/api/v1/auth/google");

    expect(res.statusCode).toBe(302);
    const location = res.headers.location ?? "";
    const authUrl = new URL(location);
    expect(authUrl.origin).toBe("https://accounts.google.com");
    expect(authUrl.searchParams.get("client_id")).toBe("test-google-client-id");
    expect(authUrl.searchParams.get("redirect_uri")).toBe(
      "http://localhost:5173/api/v1/auth/google/callback",
    );
    expect(authUrl.searchParams.get("response_type")).toBe("code");
    expect(authUrl.searchParams.get("scope")).toBe("openid email profile");

    const stateCookie = extractCookieValue(
      res.headers["set-cookie"] as string[] | undefined,
      "google_oauth_state",
    );
    expect(stateCookie).toBeTruthy();
    expect(authUrl.searchParams.get("state")).toBe(stateCookie);
  });

  test("GET /api/v1/auth/google/callback redirects with error when state is invalid", async () => {
    const res = await request(app)
      .get("/api/v1/auth/google/callback?code=fake-code&state=wrong-state")
      .set("Cookie", ["google_oauth_state=expected-state"]);

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toContain("http://localhost:5173/?error=");
  });

  test("GET /api/v1/auth/google/callback redirects with error on access_denied", async () => {
    const res = await request(app)
      .get("/api/v1/auth/google/callback?error=access_denied")
      .set("Cookie", ["google_oauth_state=expected-state"]);

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(
      "http://localhost:5173/?error=Google%20sign-in%20was%20cancelled",
    );
  });

  test("GET /api/v1/auth/google/callback creates Google user, sets refresh cookie, and rejects password login", async () => {
    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "google-access-token" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: "google-sub-123",
            email: "alice@example.com",
            email_verified: true,
            name: "Alice Google",
            picture: "https://example.com/avatar.png",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    globalThis.fetch = fetchMock;

    const res = await request(app)
      .get("/api/v1/auth/google/callback?code=auth-code-123&state=valid-state")
      .set("Cookie", ["google_oauth_state=valid-state"]);

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("http://localhost:5173/chat");

    const refreshCookie = extractCookieValue(
      res.headers["set-cookie"] as string[] | undefined,
      env.refreshCookieName,
    );
    expect(refreshCookie).toBeTruthy();

    const user = await userDao.findByEmail("alice@example.com");
    expect(user).toBeTruthy();
    expect(user?.googleId).toBe("google-sub-123");
    expect(user?.authProvider).toBe("google");
    expect(user?.avatar).toBe("https://example.com/avatar.png");

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${env.refreshCookieName}=${refreshCookie}`]);
    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.body).toHaveProperty("accessToken");
    expect(refreshRes.body.user.avatar).toBe("https://example.com/avatar.png");

    const passwordLoginRes = await request(app).post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "somepassword",
    });
    expect(passwordLoginRes.statusCode).toBe(401);
  });

  test("GET /api/v1/auth/google/callback links existing local account by verified email", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "Bob Local",
      email: "bob@example.com",
      password: "password123",
    });

    const fetchMock = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "google-access-token" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: "google-sub-456",
            email: "bob@example.com",
            email_verified: true,
            name: "Bob Google",
            picture: "https://example.com/bob.png",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    globalThis.fetch = fetchMock;

    const res = await request(app)
      .get("/api/v1/auth/google/callback?code=auth-code-456&state=valid-state")
      .set("Cookie", ["google_oauth_state=valid-state"]);

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("http://localhost:5173/chat");

    const linkedUser = await userDao.findByEmail("bob@example.com");
    expect(linkedUser?.googleId).toBe("google-sub-456");
    expect(linkedUser?.passwordHash).toBeTruthy();

    const localLoginRes = await request(app).post("/api/v1/auth/login").send({
      email: "bob@example.com",
      password: "password123",
    });
    expect(localLoginRes.statusCode).toBe(200);
  });
});
