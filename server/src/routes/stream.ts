import { Router, Request, Response } from "express";
import Redis from "ioredis";
import { eq, desc } from "drizzle-orm";
import { schema } from "@studybuddy/shared";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { packChannel } from "../redis.js";

const router = Router();

const TERMINAL_STATUSES = new Set(["done", "error", "ingested"]);
const OUTPUT_TYPES = [
  "formatted_transcript", "summary", "glossary", "flashcards",
  "mcq", "saq", "misconceptions", "concept_map",
];

router.get("/jobs/:packId/stream", async (req: Request, res: Response) => {
  const { packId } = req.params;

  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Check current output state before subscribing so the client doesn't miss
  // sections that already completed before they connected.
  const existing = await db
    .select({ type: schema.outputs.type, status: schema.outputs.status })
    .from(schema.outputs)
    .where(eq(schema.outputs.studyPackId, packId));

  for (const out of existing) {
    send("section", { type: out.type, status: out.status, progress: existing.length });
  }

  // Check if pack is already terminal
  const lastEvent = await db
    .select({ status: schema.packStatusEvents.status })
    .from(schema.packStatusEvents)
    .where(eq(schema.packStatusEvents.studyPackId, packId))
    .orderBy(desc(schema.packStatusEvents.id))
    .limit(1);

  const latestStatus = lastEvent[0]?.status ?? "";
  const isDone = existing.length === OUTPUT_TYPES.length &&
    existing.every((o) => o.status !== "pending");

  if (isDone || TERMINAL_STATUSES.has(latestStatus) && latestStatus !== "ingested") {
    send("done", { status: latestStatus });
    res.end();
    return;
  }

  // Subscribe to Redis Pub/Sub for live updates
  const subscriber = new Redis(config.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: null });
  await subscriber.connect();
  await subscriber.subscribe(packChannel(packId));

  let doneCount = existing.filter((o) => o.status !== "pending").length;

  subscriber.on("message", (_channel, message) => {
    try {
      const event = JSON.parse(message) as { type: string; status: string; progress: number };
      doneCount = event.progress;
      send("section", event);

      if (doneCount >= OUTPUT_TYPES.length) {
        send("done", { status: "done" });
        cleanup();
      }
    } catch {
      // malformed message — ignore
    }
  });

  const cleanup = () => {
    void subscriber.unsubscribe().finally(() => subscriber.disconnect());
    res.end();
  };

  req.on("close", cleanup);

  // Safety timeout: close after 10 minutes regardless
  const timeout = setTimeout(cleanup, 10 * 60 * 1000);
  req.on("close", () => clearTimeout(timeout));
});

export { router as streamRouter };
