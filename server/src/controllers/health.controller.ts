import type { Request, Response } from "express";
import mongoose from "mongoose";

export const healthCheck = async (_req: Request, res: Response) => {
  const isConnected = mongoose.connection.readyState === 1;
  let dbHealthy = false;

  if (isConnected) {
    try {
      await mongoose.connection.db?.admin().ping();
      dbHealthy = true;
    } catch {
      dbHealthy = false;
    }
  }

  const statusCode = dbHealthy ? 200 : 503;
  res.status(statusCode).json({
    status: dbHealthy ? "ok" : "degraded",
    database: dbHealthy ? "connected" : "disconnected",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
};
