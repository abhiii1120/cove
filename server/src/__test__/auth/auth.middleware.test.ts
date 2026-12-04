import jwt from "jsonwebtoken";
import { jest } from "@jest/globals";
import type { NextFunction, Request, Response } from "express";
import { authUserMiddleware } from "../../middlewares/auth-user.js";
import { env } from "../../config/env.js";
import { signAccessToken, signRefreshToken } from "../../utils/jwt.js";

function createMockReq(authorization?: string): Request {
  return {
    headers: authorization !== undefined ? { authorization } : {},
  } as Request;
}

describe("authUserMiddleware", () => {
  const mockRes = {} as Response;

  test("throws 401 when Authorization header is missing", () => {
    const req = createMockReq();
    const next = jest.fn() as NextFunction;

    expect(() => authUserMiddleware(req, mockRes, next)).toThrow(
      "Authorization token is required",
    );
    expect(next).not.toHaveBeenCalled();
  });

  test("throws 401 when scheme is not Bearer or token is empty", () => {
    const next = jest.fn() as NextFunction;

    expect(() =>
      authUserMiddleware(createMockReq("Basic abc123"), mockRes, next),
    ).toThrow("Invalid authorization format");
    expect(() =>
      authUserMiddleware(createMockReq("Bearer "), mockRes, next),
    ).toThrow("Invalid authorization format");
    expect(next).not.toHaveBeenCalled();
  });

  test("throws 401 when token signature is invalid or expired", () => {
    const next = jest.fn() as NextFunction;
    const expiredToken = jwt.sign(
      { userId: "user-1", email: "user@example.com", type: "access" },
      env.jwtAccessSecret,
      { expiresIn: -10 },
    );

    expect(() =>
      authUserMiddleware(createMockReq("Bearer invalid.jwt.token"), mockRes, next),
    ).toThrow("Invalid or expired access token");
    expect(() =>
      authUserMiddleware(createMockReq(`Bearer ${expiredToken}`), mockRes, next),
    ).toThrow("Invalid or expired access token");
    expect(next).not.toHaveBeenCalled();
  });

  test("throws 401 when a refresh token or non-access payload is presented", () => {
    const next = jest.fn() as NextFunction;
    const refreshToken = signRefreshToken({
      userId: "user-1",
      sessionId: "session-1",
    });
    const wrongTypeAccess = jwt.sign(
      { userId: "user-1", email: "user@example.com", type: "refresh" },
      env.jwtAccessSecret,
      { expiresIn: "15m" },
    );

    expect(() =>
      authUserMiddleware(createMockReq(`Bearer ${refreshToken}`), mockRes, next),
    ).toThrow("Invalid or expired access token");
    expect(() =>
      authUserMiddleware(
        createMockReq(`Bearer ${wrongTypeAccess}`),
        mockRes,
        next,
      ),
    ).toThrow("Invalid or expired access token");
    expect(next).not.toHaveBeenCalled();
  });

  test("attaches decoded user payload to req.user and calls next for valid access token", () => {
    const next = jest.fn() as NextFunction;
    const accessToken = signAccessToken({
      userId: "user-123",
      email: "user@example.com",
    });
    const req = createMockReq(`Bearer ${accessToken}`);

    authUserMiddleware(req, mockRes, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toMatchObject({
      userId: "user-123",
      email: "user@example.com",
      type: "access",
    });
  });
});
