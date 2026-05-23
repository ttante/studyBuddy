import type { ConnectionOptions, WorkerOptions, QueueOptions } from "bullmq";

export const QUEUES = {
  INGEST:        "ingest",
  TRANSCRIPTION: "transcription",
  GENERATION:    "generation",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export function redisConnectionFromUrl(url: string): ConnectionOptions {
  const { hostname, port } = new URL(url);
  return { host: hostname, port: Number(port) || 6379 };
}

const baseJobOptions = {
  removeOnComplete: { count: 500 },
  removeOnFail:     { count: 1000 },
};

export const QUEUE_CONFIGS: Record<QueueName, { queue: QueueOptions; worker: Pick<WorkerOptions, "concurrency"> }> = {
  [QUEUES.INGEST]: {
    queue: {
      defaultJobOptions: {
        ...baseJobOptions,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
      },
    },
    worker: { concurrency: 5 },
  },
  [QUEUES.TRANSCRIPTION]: {
    queue: {
      defaultJobOptions: {
        ...baseJobOptions,
        attempts: 2,
        backoff: { type: "fixed", delay: 30_000 },
      },
    },
    worker: { concurrency: 1 },
  },
  [QUEUES.GENERATION]: {
    queue: {
      defaultJobOptions: {
        ...baseJobOptions,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
      },
    },
    worker: { concurrency: 3 },
  },
};
