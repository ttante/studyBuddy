import { Queue, Worker } from "bullmq";
import { z } from "zod";
import { QUEUES, QUEUE_CONFIGS, redisConnectionFromUrl, createDb, schema } from "@studybuddy/shared";
import { makeIngestProcessor } from "./processors/ingest.js";
import { makeGenerationProcessor } from "./processors/generation.js";

const env = z
  .object({
    REDIS_URL:      z.string().url(),
    DATABASE_URL:   z.string().url(),
    LM_STUDIO_URL:  z.string().url().default("http://localhost:1234"),
    AI_SERVICE_URL: z.string().url().default("http://localhost:8000"),
    NODE_ENV:       z.enum(["development", "production", "test"]).default("development"),
  })
  .parse(process.env);

const connection = redisConnectionFromUrl(env.REDIS_URL);
const db = createDb(env.DATABASE_URL);

// ─── DLQ handler ─────────────────────────────────────────────────────────────
async function onFailed(
  queueName: string,
  jobId: string | undefined,
  payload: unknown,
  error: Error,
) {
  try {
    await db.insert(schema.dlq).values({
      queue:     queueName,
      payload:   payload as Record<string, unknown>,
      error:     error.message,
      traceback: error.stack ?? null,
    });
    console.error(`[${queueName}] job ${jobId} moved to DLQ:`, error.message);
  } catch (dbErr) {
    console.error(`[${queueName}] failed to write DLQ entry:`, dbErr);
  }
}

// ─── Queue instances (used by server to enqueue jobs) ────────────────────────
export const queues = {
  [QUEUES.INGEST]:        new Queue(QUEUES.INGEST,        { connection, ...QUEUE_CONFIGS[QUEUES.INGEST].queue }),
  [QUEUES.TRANSCRIPTION]: new Queue(QUEUES.TRANSCRIPTION, { connection, ...QUEUE_CONFIGS[QUEUES.TRANSCRIPTION].queue }),
  [QUEUES.GENERATION]:    new Queue(QUEUES.GENERATION,    { connection, ...QUEUE_CONFIGS[QUEUES.GENERATION].queue }),
};

// ─── Workers ─────────────────────────────────────────────────────────────────
const ingestProcessor    = makeIngestProcessor(db, queues[QUEUES.GENERATION]);
const generationProcessor = makeGenerationProcessor(db);

function makeWorker(name: string) {
  const cfg = QUEUE_CONFIGS[name as keyof typeof QUEUE_CONFIGS];

  const processor =
    name === QUEUES.INGEST      ? ingestProcessor :
    name === QUEUES.GENERATION  ? generationProcessor :
    async (job: { id?: string }) => {
      console.log(`[${name}] processing job ${job.id} (processor not yet wired)`);
    };

  const w = new Worker(
    name,
    processor,
    { connection, ...cfg.worker },
  );

  w.on("error",   (err)  => console.error(`[${name}] worker error:`, err.message));
  w.on("failed",  (job, err) => {
    if (!job) return;
    const attemptsLeft = (job.opts.attempts ?? 1) - job.attemptsMade;
    if (attemptsLeft <= 0) {
      void onFailed(name, job.id, job.data, err);
    }
  });

  return w;
}

const workers: Worker[] = [
  makeWorker(QUEUES.INGEST),
  makeWorker(QUEUES.TRANSCRIPTION),
  makeWorker(QUEUES.GENERATION),
];

console.log(`[worker] started (${env.NODE_ENV}) — queues: ${Object.values(QUEUES).join(", ")}`);

// ─── Graceful shutdown ────────────────────────────────────────────────────────
async function shutdown(signal: string) {
  console.log(`[worker] ${signal} received — draining in-flight jobs (max 30s)`);

  const timeout = setTimeout(() => {
    console.error("[worker] drain timeout — forcing exit");
    process.exit(1);
  }, 30_000);

  await Promise.all(workers.map((w) => w.close()));

  clearTimeout(timeout);
  console.log("[worker] clean shutdown");
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT",  () => void shutdown("SIGINT"));
