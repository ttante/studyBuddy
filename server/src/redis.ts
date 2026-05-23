import Redis from "ioredis";
import { config } from "./config.js";

export const redis = new Redis(config.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: null });

export function packChannel(packId: string): string {
  return `pack:${packId}:events`;
}
