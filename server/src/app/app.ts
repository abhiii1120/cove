import express from "express";
import helmet from "helmet";
import ErrorHandler from "../middlewares/errorhandler.js";
import morgan from "morgan";
import { router } from "../routes/index.js";
import { apiRateLimiter } from "../middlewares/rateLimiter.js";
import { healthCheck } from "../controllers/health.controller.js";
import cookieParser from "cookie-parser";
import path from "path";
import url from "url";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

export const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "https://accounts.google.com"],
        fontSrc: ["'self'", "data:", "https:"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(express.json({ limit: "25mb" }));
app.use(cookieParser());
app.use(morgan("dev"));

app.get("/health", healthCheck);

app.use(express.static(path.join(__dirname, "..", "public")));

app.use("/api/v1", apiRateLimiter, router);

app.get("*splat", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.use(ErrorHandler);