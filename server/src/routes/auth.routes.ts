import { Router } from "express";
import { loginValidation, registerValidation } from "../validations/auth.validation.js";
import { validateRequest } from "../validations/validate-request.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import {
  getProfile,
  googleAuth,
  googleCallback,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  revokeSession,
} from "../controllers/auth.controller.js";
import { authUserMiddleware } from "../middlewares/auth-user.js";

const authRouter = Router();

authRouter.post('/register',registerValidation,validateRequest,asyncHandler(register));

authRouter.post('/login',loginValidation,validateRequest,asyncHandler(login));

authRouter.get('/google',googleAuth);

authRouter.get('/google/callback',googleCallback);

authRouter.post('/refresh',refresh);
authRouter.post('/logout',logout);
authRouter.get('/profile', authUserMiddleware, asyncHandler(getProfile));
authRouter.delete('/sessions/:sessionId', authUserMiddleware, asyncHandler(revokeSession));
authRouter.post('/logout-all', authUserMiddleware, asyncHandler(logoutAll));

export default authRouter;
