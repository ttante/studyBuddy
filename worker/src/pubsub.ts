import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

const pub = new Redis(REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: null });

export function packChannel(packId: string): string {
  return `pack:${packId}:events`;
}

export interface SectionEvent {
  type:     string;
  status:   "done" | "error";
  progress: number; // 0-8 sections completed
}

export async function publishSectionEvent(packId: string, event: SectionEvent): Promise<void> {
  await pub.publish(packChannel(packId), JSON.stringify(event));
}
