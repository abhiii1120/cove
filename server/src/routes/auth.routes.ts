import { Router } from "express";
import { loginValidation, registerValidation } from "../validations/auth.validation.js";
import { validateRequest } from "../validations/validate-request.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import {
  addMemoryFact,
  clearMemoryFacts,
  deleteMemoryFact,
  getProfile,
  googleAuth,
  googleCallback,
  listMemoryFacts,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  revokeSession,
} from "../controllers/auth.controller.js";
import { authUserMiddleware } from "../middlewares/auth-user.js";
import { authRateLimiter } from "../middlewares/rateLimiter.js";

const authRouter = Router();

authRouter.post('/register', authRateLimiter, registerValidation, validateRequest, asyncHandler(register));

authRouter.post('/login', authRateLimiter, loginValidation, validateRequest, asyncHandler(login));

authRouter.get('/google', authRateLimiter, googleAuth);

authRouter.get('/google/callback',googleCallback);

authRouter.post('/refresh',refresh);
authRouter.post('/logout',logout);
authRouter.get('/profile', authUserMiddleware, asyncHandler(getProfile));
authRouter.delete('/sessions/:sessionId', authUserMiddleware, asyncHandler(revokeSession));
authRouter.post('/logout-all', authUserMiddleware, asyncHandler(logoutAll));
authRouter.get('/memory', authUserMiddleware, asyncHandler(listMemoryFacts));
authRouter.post('/memory', authUserMiddleware, asyncHandler(addMemoryFact));
authRouter.delete('/memory/:factId', authUserMiddleware, asyncHandler(deleteMemoryFact));
authRouter.delete('/memory', authUserMiddleware, asyncHandler(clearMemoryFacts));

export default authRouter;
