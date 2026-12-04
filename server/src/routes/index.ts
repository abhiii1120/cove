import { Router } from "express";
import authRouter from "./auth.routes.js";
import { chatRouter } from "./chat.routes.js";
import { healthCheck } from "../controllers/health.controller.js";

const router = Router();

router.get("/health", healthCheck);
router.use("/auth", authRouter);
router.use("/chat", chatRouter);

export { router };