import "dotenv/config";
import type { AppEnv } from "../types/env.js";

function required(name: string, fallback?: string): string {
  let value = process.env[name] ?? fallback;
  if (!value) throw new Error(`missing environment variable: ${name}`);

  return value;
}

export const env: AppEnv = {
  port: Number(process.env.PORT ?? 5000),
  mongoUri: required("MONGODB_URI"),
  nodeEnv: process.env.NODE_ENV ?? "development",
  jwtAccessSecret: required("JWT_ACCESS_SECRET", "dev_access_secret"),
  jwtRefreshSecret: required("JWT_REFRESH_SECRET", "dev_refresh_secret"),
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL ?? "15m",
  refreshTokenTtl: process.env.REFRESH_TOKEN_TTL ?? "7d",
  refreshCookieName: process.env.REFRESH_COOKIE_NAME ?? "refreshToken",
  geminiApiKey: required("GEMINI_API_KEY"),
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  geminiImageModel:
    process.env.GEMINI_IMAGE_MODEL ?? "gemini-2.5-flash-image",
  tvlyApiKey: required("TVLY_API_KEY"),
  langsmithapikey: required("LANGSMITH_API_KEY"),
  cookieSecure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === "true"
    : process.env.NODE_ENV === "production",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL ?? "",
  clientUrl: process.env.CLIENT_URL ?? "",
};

export const isProduction = env.nodeEnv === "production";
