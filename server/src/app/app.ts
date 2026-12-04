import express from "express";
import ErrorHandler from "../middlewares/errorhandler.js";
import morgan from "morgan";
import { router } from "../routes/index.js";
import cookieParser from "cookie-parser";
import path from "path";
import url from "url";

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

export const app = express();

app.set("trust proxy", 1);
app.use(express.json({ limit: "25mb" }));
app.use(cookieParser())
app.use(morgan("dev"));

app.use(express.static(path.join(__dirname,"..","public")))

app.use("/api/v1",router);

app.get("*splat",(_req,res) => {
    res.sendFile(path.join(__dirname,"..","public","index.html"));
})

app.use(ErrorHandler)