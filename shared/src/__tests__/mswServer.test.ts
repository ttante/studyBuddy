import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "../test/index.js";

beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
afterAll(() => mswServer.close());
afterEach(() => mswServer.resetHandlers());

const AI = process.env.AI_SERVICE_URL ?? "http://localhost:8000";
const LM = process.env.LM_STUDIO_URL  ?? "http://localhost:1234";

describe("mswServer default handlers", () => {
  it("intercepts POST /embed", async () => {
    const res = await fetch(`${AI}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: ["hello", "world"] }),
    });
    const data = await res.json() as { embeddings: number[][] };
    expect(data.embeddings).toHaveLength(2);
    expect(data.embeddings[0]).toHaveLength(768);
  });

  it("intercepts POST /chunk", async () => {
    const res = await fetch(`${AI}/chunk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript: "test transcript" }),
    });
    const data = await res.json() as { chunks: { content: string }[] };
    expect(data.chunks).toHaveLength(1);
    expect(data.chunks[0].content).toBe("test transcript");
  });

  it("intercepts LM Studio completions", async () => {
    const res = await fetch(`${LM}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
    });
    const data = await res.json() as { choices: { message: { content: string } }[] };
    expect(data.choices[0].message.content).toBeTruthy();
  });

  it("allows per-test handler overrides", async () => {
    mswServer.use(
      http.post(`${AI}/embed`, () => HttpResponse.json({ embeddings: [[1, 2, 3]] })),
    );
    const res = await fetch(`${AI}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: ["x"] }),
    });
    const data = await res.json() as { embeddings: number[][] };
    expect(data.embeddings[0]).toEqual([1, 2, 3]);
  });
});
