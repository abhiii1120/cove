import type { Request, Response } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

function buildLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  keyByUser?: boolean;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
    ...(options.keyByUser
      ? {
          keyGenerator: (req: Request) =>
            req.user?.userId || ipKeyGenerator(req.ip ?? "unknown"),
        }
      : {}),
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        message: options.message,
        success: false,
      });
    },
  });
}

export const apiRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Please slow down and try again shortly.",
});

export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many authentication attempts. Please wait a few minutes and try again.",
});

export const chatRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyByUser: true,
  message: "You are sending messages too quickly. Please wait a moment and try again.",
});

export const uploadRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyByUser: true,
  message: "Too many file uploads. Please wait a few minutes and try again.",
});
