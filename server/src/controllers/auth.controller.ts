import type { Request, Response } from "express";
import type {
  LoginUserRequest,
  RegisterUserRequest,
  UserResponse,
} from "../types/user.js";
import { userDao } from "../dao/user.dao.js";
import alreadyExistsError from "../utils/errors/alreadyExists.js";
import { comparePassword, hashPassword, sha256 } from "../utils/crypto.js";
import { Types } from "mongoose";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";
import { env } from "../config/env.js";
import type {
  AuthSuccessResponse,
  RefreshTokenResponse,
} from "../types/auth.js";
import notFound from "../utils/errors/notFound.js";
import unauthorizedError from "../utils/errors/unauthorized.js";
import { randomBytes, timingSafeEqual } from "crypto";
import { sessionDao } from "../dao/session.dao.js";
import { contextDao, type MemoryCategory } from "../dao/context.dao.js";
import BadRequestError from "../utils/errors/badRequest.js";
import {
  buildGoogleAuthUrl,
  exchangeGoogleCode,
  fetchGoogleUserProfile,
  isGoogleOAuthConfigured,
} from "../services/googleAuth.service.js";

async function createSessionAndTokens(params: {
  userId: string;
  email: string;
  userAgent: string;
  ipAddress: string;
}) {
  const sessionId = new Types.ObjectId().toString();
  const refreshToken = signRefreshToken({ userId: params.userId, sessionId });
  const accessToken = signAccessToken({
    userId: params.userId,
    email: params.email,
  });

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await sessionDao.createSession({
    sessionId,
    userId: params.userId,
    refreshTokenHash: sha256(refreshToken),
    expiresAt,
    userAgent: params.userAgent,
    ipAddress: params.ipAddress,
  });

  return { accessToken, refreshToken, sessionId };
}

const GOOGLE_STATE_COOKIE = "google_oauth_state";
const GOOGLE_STATE_TTL_MS = 10 * 60 * 1000;

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.cookieSecure,
    path: "/",
  };
}

function getClientBaseUrl(): string {
  return env.clientUrl.replace(/\/+$/, "");
}

function getGoogleCallbackUrl(req: Request): string {
  if (env.googleCallbackUrl) return env.googleCallbackUrl;
  return `${req.protocol}://${req.get("host")}/api/v1/auth/google/callback`;
}

function redirectWithAuthError(res: Response, message: string) {
  const base = getClientBaseUrl();
  const target = `${base}/?error=${encodeURIComponent(message)}`;
  return res.redirect(target);
}

function statesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function normalizeDisplayName(name: string | undefined, email: string): string {
  const trimmed = name?.trim() ?? "";
  if (trimmed.length >= 2) return trimmed;
  const emailPrefix = (email.split("@")[0] ?? "User").trim();
  if (emailPrefix.length >= 2) return emailPrefix;
  return `${emailPrefix} user`.trim();
}

function sanitizeUser(user: {
  _id: string;
  name: string;
  email: string;
  avatar?: string | null | undefined;
  authProvider?: string | null | undefined;
}): UserResponse {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar ?? null,
    authProvider: user.authProvider === "google" ? "google" : "local",
  };
}

export const register = async (req: Request, res: Response) => {
  const { email, password, name } = req.body as RegisterUserRequest;

  const isExisting = await userDao.findByEmail(String(email));
  if (isExisting) {
    throw new alreadyExistsError("User already exists");
  }

  const passwordHash = await hashPassword(String(password));

  const user = await userDao.createUser({
    name: String(name),
    email: String(email).toLowerCase(),
    passwordHash,
  });

  const createSessionPayload = {
    userId: user._id.toString(),
    email: user.email,
    userAgent: req.headers["user-agent"] ?? "unknown",
    ipAddress: req.ip ?? "unknown",
  };

  const [{ accessToken, refreshToken }, tokenUsage] = await Promise.all([
    createSessionAndTokens(createSessionPayload),
    userDao.getDailyTokenUsage(user._id.toString()),
  ]);

  res.cookie(env.refreshCookieName, refreshToken, cookieOptions());
  const response = {
    accessToken,
    message: "Registered Successfully",
    user: sanitizeUser({
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      authProvider: user.authProvider,
    }),
    tokenUsage,
  };

  res.status(201).json(response);
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as LoginUserRequest;

  const user = await userDao.findByEmail(String(email));

  if (!user) throw new notFound("User not found");

  if (!user.passwordHash) {
    throw new unauthorizedError(
      "This account uses Google Sign-In. Please continue with Google.",
    );
  }

  const isValid = await comparePassword(String(password), user.passwordHash);

  if (!isValid) {
    throw new unauthorizedError("Password doesn't match");
  }

  const createSessionPayload = {
    userId: user._id.toString(),
    email: user.email,
    userAgent: req.headers["user-agent"] ?? "unknown",
    ipAddress: req.ip ?? "unknown",
  };

  const [{ accessToken, refreshToken }, tokenUsage] = await Promise.all([
    createSessionAndTokens(createSessionPayload),
    userDao.getDailyTokenUsage(user._id.toString()),
  ]);

  res.cookie(env.refreshCookieName, refreshToken, cookieOptions());

  const response = {
    message: "Logged in successfully",
    accessToken,
    user: sanitizeUser({
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      authProvider: user.authProvider,
    }),
    tokenUsage,
  };

  res.status(200).json(response);
};

/**
 * excahnges a valid refresh token for a new access token + a new refresh token.
 * also validates that the token hasn't
 * been tampered with, revoked, or reused, and creates a fresh session to replace the old one.
 */
export const refresh = async (req: Request, res: Response) => {
  const incomingToken =
    req.cookies?.[env.refreshCookieName] ??
    (req.body?.refreshToken ? String(req.body.refreshToken) : "");
  if (!incomingToken) throw new unauthorizedError("Refreh token is required");

  const payload = verifyRefreshToken(incomingToken);

  if (payload.type !== "refresh")
    throw new unauthorizedError("Invalid refresh token type");

  const session = await sessionDao.findActiveById(payload.sessionId);

  if (!session) throw new unauthorizedError("Session is not active");

  const user = await userDao.findById(payload.userId);
  if (!user) {
    await sessionDao.revokeById(payload.sessionId);
    throw new unauthorizedError("User not found for session");
  }

  const sameToken = sha256(incomingToken) === session.refreshTokenHash;
  if (!sameToken) {
    await sessionDao.revokeById(payload.sessionId);
    throw new unauthorizedError("Invalid sesion token");
  }

  await sessionDao.revokeById(payload.sessionId);
  const nextAccessToken = signAccessToken({
    userId: payload.userId,
    email: user.email,
  });

  const nextSessionId = new Types.ObjectId().toString();
  const nextRefreshToken = signRefreshToken({
    userId: payload.userId,
    sessionId: nextSessionId,
  });

  await sessionDao.createSession({
    sessionId: nextSessionId,
    userId: payload.userId,
    refreshTokenHash: sha256(nextRefreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    userAgent: req.headers["user-agent"] ?? "unknown",
    ipAddress: req.ip ?? "unknown",
  });

  const tokenUsage = await userDao.getDailyTokenUsage(payload.userId);

  res.cookie(env.refreshCookieName, nextRefreshToken, cookieOptions());

  const response = {
    message: "Token refeshed",
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    user: sanitizeUser({
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      authProvider: user.authProvider,
    }),
    tokenUsage,
  };

  res.status(200).json(response);
};

export const logout = async (req:Request,res:Response) => {
  const incomingToken = req.cookies?.[env.refreshCookieName] ?? (req.body?.refreshToken ? String(req.body.refreshToken) : "");

  if(incomingToken){
    try {
      const payload = verifyRefreshToken(incomingToken);
      await sessionDao.revokeById(payload.sessionId);
    } catch {
      
    }
  }

  res.clearCookie(env.refreshCookieName,cookieOptions());
  res.status(200).json({
    message:"logged out successfully",
  })
}

export const getProfile = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  const user = await userDao.findById(authUser.userId);
  if (!user) {
    throw new notFound("User not found");
  }

  let currentSessionId: string | null = null;
  const incomingToken = req.cookies?.[env.refreshCookieName];
  if (typeof incomingToken === "string" && incomingToken) {
    try {
      const payload = verifyRefreshToken(incomingToken);
      currentSessionId = payload.sessionId;
    } catch {
      currentSessionId = null;
    }
  }

  const [sessions, tokenUsage] = await Promise.all([
    sessionDao.findActiveByUser(authUser.userId),
    userDao.getDailyTokenUsage(authUser.userId),
  ]);

  res.status(200).json({
    user: sanitizeUser({
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      authProvider: user.authProvider,
    }),
    tokenUsage,
    sessions: sessions.map((session) => ({
      id: session._id.toString(),
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      lastUsedAt: session.lastUsedAt,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: currentSessionId === session._id.toString(),
    })),
  });
};

export const revokeSession = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  const sessionId = String(req.params.sessionId || "");
  if (!Types.ObjectId.isValid(sessionId)) {
    throw new notFound("Session not found");
  }

  const revoked = await sessionDao.revokeByIdAndUser(sessionId, authUser.userId);
  if (!revoked) {
    throw new notFound("Session not found");
  }

  res.status(200).json({
    message: "Session revoked",
    sessionId,
  });
};

export const logoutAll = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  await sessionDao.revokeAllByUser(authUser.userId);
  res.clearCookie(env.refreshCookieName, cookieOptions());

  res.status(200).json({
    message: "Logged out from all devices",
  });
};

const ALLOWED_MEMORY_CATEGORIES = new Set<MemoryCategory>([
  "identity",
  "preference",
  "goal",
  "context",
  "general",
]);

export const listMemoryFacts = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  const facts = await contextDao.listFactsByUser(authUser.userId);
  res.status(200).json({ facts });
};

export const addMemoryFact = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  const content =
    typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content || content.length > 300) {
    throw new BadRequestError(
      "Memory fact must be between 1 and 300 characters.",
    );
  }

  const rawCategory =
    typeof req.body?.category === "string" ? req.body.category : "general";
  const category = ALLOWED_MEMORY_CATEGORIES.has(rawCategory as MemoryCategory)
    ? (rawCategory as MemoryCategory)
    : "general";

  const { fact, added } = await contextDao.addFact({
    userId: authUser.userId,
    content,
    category,
  });

  res.status(added ? 201 : 200).json({
    fact,
    added,
  });
};

export const deleteMemoryFact = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  const factId = String(req.params.factId || "");
  const deleted = await contextDao.deleteFact({
    userId: authUser.userId,
    factId,
  });

  if (!deleted) {
    throw new notFound("Memory fact not found");
  }

  res.status(200).json({
    message: "Memory fact removed",
    factId,
  });
};

export const clearMemoryFacts = async (req: Request, res: Response) => {
  const authUser = req.user;
  if (!authUser) {
    throw new unauthorizedError("Unauthorized access");
  }

  await contextDao.clearFacts(authUser.userId);
  res.status(200).json({
    message: "All memory facts cleared",
  });
};

export const googleAuth = (req: Request, res: Response) => {
  if (!isGoogleOAuthConfigured()) {
    return redirectWithAuthError(
      res,
      "Google login is not configured on the server yet.",
    );
  }

  const state = randomBytes(32).toString("hex");
  const redirectUri = getGoogleCallbackUrl(req);

  res.cookie(GOOGLE_STATE_COOKIE, state, {
    ...cookieOptions(),
    maxAge: GOOGLE_STATE_TTL_MS,
  });

  return res.redirect(buildGoogleAuthUrl({ state, redirectUri }));
};

export const googleCallback = async (req: Request, res: Response) => {
  const expectedState = req.cookies?.[GOOGLE_STATE_COOKIE] as string | undefined;
  res.clearCookie(GOOGLE_STATE_COOKIE, cookieOptions());

  if (!isGoogleOAuthConfigured()) {
    return redirectWithAuthError(
      res,
      "Google login is not configured on the server yet.",
    );
  }

  const oauthError =
    typeof req.query.error === "string" ? req.query.error : undefined;
  if (oauthError) {
    const message =
      oauthError === "access_denied"
        ? "Google sign-in was cancelled"
        : "Google sign-in failed";
    return redirectWithAuthError(res, message);
  }

  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";

  if (!code || !state || !expectedState || !statesMatch(state, expectedState)) {
    return redirectWithAuthError(
      res,
      "Invalid or expired Google sign-in session. Please try again.",
    );
  }

  try {
    const redirectUri = getGoogleCallbackUrl(req);
    const tokens = await exchangeGoogleCode({ code, redirectUri });
    const profile = await fetchGoogleUserProfile(tokens.access_token);

    if (profile.email_verified === false) {
      return redirectWithAuthError(
        res,
        "Your Google email address must be verified to sign in.",
      );
    }

    const normalizedEmail = profile.email.toLowerCase();
    let user = await userDao.findByGoogleId(profile.sub);

    if (!user) {
      const existingByEmail = await userDao.findByEmail(normalizedEmail);
      if (existingByEmail) {
        user = await userDao.linkGoogleAccount(existingByEmail._id.toString(), {
          googleId: profile.sub,
          avatar: profile.picture ?? null,
        });
      } else {
        user = await userDao.createUser({
          name: normalizeDisplayName(profile.name, normalizedEmail),
          email: normalizedEmail,
          googleId: profile.sub,
          authProvider: "google",
          avatar: profile.picture ?? null,
        });
      }
    }

    if (!user) {
      return redirectWithAuthError(res, "Unable to sign in with Google");
    }

    const { refreshToken } = await createSessionAndTokens({
      userId: user._id.toString(),
      email: user.email,
      userAgent: req.headers["user-agent"] ?? "unknown",
      ipAddress: req.ip ?? "unknown",
    });

    res.cookie(env.refreshCookieName, refreshToken, cookieOptions());
    return res.redirect(`${getClientBaseUrl()}/chat`);
  } catch (error) {
    console.error("Google OAuth callback error:", error);
    const raw = error instanceof Error ? error.message : "";
    let userMessage = "Unable to complete Google sign-in. Please try again.";
    if (/invalid_grant/i.test(raw)) {
      userMessage = "Google authorization expired. Please try signing in again.";
    } else if (/invalid_client|redirect_uri_mismatch/i.test(raw)) {
      userMessage =
        "Google sign-in is misconfigured on the server (client or redirect URI mismatch).";
    }
    return redirectWithAuthError(res, userMessage);
  }
};

