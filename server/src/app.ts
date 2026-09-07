import express from "express";
import helmet from "helmet";
import cors from "cors";
import { requestId } from "./middleware/requestId.js";
import { requireAuth } from "./middleware/auth.js";
import { authRateLimit } from "./middleware/rateLimit.js";
import { config } from "./config.js";
import { healthRouter } from "./routes/health.js";
import { ingestRouter } from "./routes/ingest.js";
import { streamRouter } from "./routes/stream.js";
import { packsRouter } from "./routes/packs.js";
import { authRouter } from "./routes/auth.js";

export const app = express();

app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({
  origin: config.CORS_ORIGIN,
  credentials: true,
}));
app.use(express.json());
app.use(requestId);

// Public routes
app.use("/", healthRouter);
app.use("/auth", authRateLimit);
app.use("/", authRouter);

// Protected routes
app.use(requireAuth);
app.use("/", ingestRouter);
app.use("/", streamRouter);
app.use("/", packsRouter);

// Global error handler — catches errors thrown by async route handlers
app.use((err: Error, _req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});
