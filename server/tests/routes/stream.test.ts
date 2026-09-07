import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { schema } from "@studybuddy/shared";
import {
  useTestDb, createUser, createStudyPack, createOutput,
} from "@studybuddy/shared/test";

const TEST_SECRET = "test-secret-for-vitest-must-be-at-least-32-chars";
function authToken() {
  return `Bearer ${jwt.sign({ sub: "00000000-0000-0000-0000-000000000001", role: "user" }, TEST_SECRET, { expiresIn: 900 })}`;
}

// ── Redis mock — captured via vi.hoisted so it's available before vi.mock runs ─
const { redisInstances } = vi.hoisted(() => ({
  redisInstances: [] as any[],
}));

vi.mock("ioredis", () => {
  function MockRedis() {
    const eventHandlers: Record<string, Function[]> = {};
    const inst = {
      connect:     vi.fn().mockResolvedValue(undefined),
      subscribe:   vi.fn().mockResolvedValue(undefined),
      unsubscribe: vi.fn().mockResolvedValue(undefined),
      disconnect:  vi.fn().mockReturnValue(undefined),
      on(event: string, fn: Function) {
        (eventHandlers[event] ??= []).push(fn);
        return inst;
      },
      _emit(event: string, ...args: any[]) {
        (eventHandlers[event] ?? []).forEach((h) => h(...args));
      },
    };
    redisInstances.push(inst);
    return inst;
  }
  return { default: MockRedis };
});

// ── DB proxy — same pattern as packs.test.ts ──────────────────────────────────
let currentDb: any;
vi.mock("../../src/db/index.js", () => ({
  get db() { return currentDb; },
}));

// Queue stub (ingest route imported via app.ts)
vi.mock("../../src/queues.js", () => ({
  ingestQueue: { add: vi.fn() },
}));

// Import app AFTER mocks are registered
const { app } = await import("../../src/app.js");

// ── Helpers ───────────────────────────────────────────────────────────────────

const OUTPUT_TYPES = [
  "formatted_transcript", "summary", "glossary", "flashcards",
  "mcq", "saq", "misconceptions", "concept_map",
];

/** Parse raw SSE text into an array of { event, data } objects. */
function parseSSE(text: string) {
  return text.trim().split(/\n\n+/).filter(Boolean).map((block) => {
    const lines = block.split("\n");
    const event = lines.find((l) => l.startsWith("event:"))?.slice("event:".length).trim() ?? "";
    const dataLine = lines.find((l) => l.startsWith("data:"))?.slice("data:".length).trim() ?? "{}";
    return { event, data: JSON.parse(dataLine) };
  });
}

describe("GET /jobs/:packId/stream", () => {
  const testDb = useTestDb();

  beforeAll(() => {
    // The module-level Redis instance from redis.ts is created at import time.
    // We clear before each test so we can identify which instance belongs to a route.
    redisInstances.length = 0;
  });

  beforeEach(() => {
    currentDb = testDb.db;
    redisInstances.length = 0;
  });

  it("returns SSE headers", async () => {
    // Use an already-done pack so the stream closes immediately
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);
    for (const type of OUTPUT_TYPES) {
      await createOutput(testDb.db, pack.id, { type, status: "done" });
    }
    await testDb.db.insert(schema.packStatusEvents).values({
      studyPackId: pack.id, status: "done", payload: {},
    });

    const res = await request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken());

    expect(res.headers["content-type"]).toMatch(/text\/event-stream/);
    expect(res.headers["cache-control"]).toBe("no-cache");
    expect(res.headers["connection"]).toBe("keep-alive");
  });

  it("replays all existing completed outputs on connect", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);
    for (const type of OUTPUT_TYPES) {
      await createOutput(testDb.db, pack.id, { type, status: "done" });
    }

    const res = await request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken());
    const events = parseSSE(res.text);
    const sectionEvents = events.filter((e) => e.event === "section");

    expect(sectionEvents).toHaveLength(OUTPUT_TYPES.length);
    const types = sectionEvents.map((e) => e.data.type as string);
    for (const t of OUTPUT_TYPES) {
      expect(types).toContain(t);
    }
  });

  it("sends 'done' event and closes when all 8 outputs are already complete", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);
    for (const type of OUTPUT_TYPES) {
      await createOutput(testDb.db, pack.id, { type, status: "done" });
    }

    const res = await request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken());
    const events = parseSSE(res.text);
    const doneEvent = events.find((e) => e.event === "done");

    expect(doneEvent).toBeDefined();
    // No Redis subscriber needed when pack is already done
    expect(redisInstances.length).toBe(0);
  });

  it("does not open a Redis subscription when pack status event is terminal", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);
    // Add a terminal status event (but not all 8 outputs — only the event matters)
    await testDb.db.insert(schema.packStatusEvents).values({
      studyPackId: pack.id, status: "error", payload: {},
    });

    const res = await request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken());
    const events = parseSSE(res.text);

    expect(events.find((e) => e.event === "done")).toBeDefined();
    expect(redisInstances.length).toBe(0);
  });

  it("creates a Redis subscription for non-terminal packs", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    // Run request and message emitter concurrently.
    // The emitter waits 50ms (enough for the route to set up its Redis subscription)
    // then sends 8 section events to close the stream.
    const emitter = async () => {
      await new Promise((r) => setTimeout(r, 50));
      const sub = redisInstances[redisInstances.length - 1];
      for (let i = 1; i <= 8; i++) {
        sub._emit("message", `pack:${pack.id}:events`, JSON.stringify({
          type: OUTPUT_TYPES[i - 1], status: "done", progress: i,
        }));
      }
    };

    await Promise.all([
      request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken()),
      emitter(),
    ]);

    expect(redisInstances.length).toBeGreaterThan(0);
    const sub = redisInstances[redisInstances.length - 1];
    expect(sub.subscribe).toHaveBeenCalledWith(`pack:${pack.id}:events`);
  });

  it("forwards section events from Redis and closes stream at 8 sections", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    const emitter = async () => {
      await new Promise((r) => setTimeout(r, 50));
      const sub = redisInstances[redisInstances.length - 1];
      for (let i = 1; i <= 8; i++) {
        sub._emit("message", `pack:${pack.id}:events`, JSON.stringify({
          type: OUTPUT_TYPES[i - 1], status: "done", progress: i,
        }));
      }
    };

    const [res] = await Promise.all([
      request(app).get(`/jobs/${pack.id}/stream`).set("Authorization", authToken()),
      emitter(),
    ]);

    const events = parseSSE(res.text);
    const sectionEvents = events.filter((e) => e.event === "section");
    const doneEvent    = events.find((e) => e.event === "done");

    expect(sectionEvents).toHaveLength(8);
    expect(doneEvent).toBeDefined();
    expect(doneEvent!.data.status).toBe("done");
  });
});
