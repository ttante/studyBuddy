import { Queue } from "bullmq";
import { QUEUES, QUEUE_CONFIGS, redisConnectionFromUrl } from "@studybuddy/shared";
import { config } from "./config.js";

const connection = redisConnectionFromUrl(config.REDIS_URL);

export const ingestQueue = new Queue(QUEUES.INGEST, {
  connection,
  ...QUEUE_CONFIGS.ingest.queue,
});
