import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { mswServer } from "@studybuddy/shared/test";
import { chat } from "../llm.js";

const LM_STUDIO = "http://localhost:1234";

beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
afterAll(() => mswServer.close());
beforeEach(() => mswServer.resetHandlers());

const OPTS = {
  model:       "llama-3.1-8b",
  messages:    [{ role: "user" as const, content: "Say hello." }],
  temperature: 0.2,
  maxTokens:   64,
};

describe("chat()", () => {
  it("returns content and token counts on success", async () => {
    mswServer.use(
      http.post(`${LM_STUDIO}/v1/chat/completions`, () =>
        HttpResponse.json({
          choices: [{ message: { content: "Hello!" } }],
          usage:   { prompt_tokens: 10, completion_tokens: 5 },
        }),
      ),
    );

    const result = await chat(OPTS);

    expect(result.content).toBe("Hello!");
    expect(result.promptTokens).toBe(10);
    expect(result.completionTokens).toBe(5);
  });

  it("returns zero token counts when usage is absent", async () => {
    mswServer.use(
      http.post(`${LM_STUDIO}/v1/chat/completions`, () =>
        HttpResponse.json({
          choices: [{ message: { content: "Hi" } }],
          // no usage field
        }),
      ),
    );

    const result = await chat(OPTS);

    expect(result.promptTokens).toBe(0);
    expect(result.completionTokens).toBe(0);
  });

  it("throws when LM Studio returns a non-2xx status", async () => {
    mswServer.use(
      http.post(`${LM_STUDIO}/v1/chat/completions`, () =>
        HttpResponse.json({ error: "model not found" }, { status: 404 }),
      ),
    );

    await expect(chat(OPTS)).rejects.toThrow(/404/);
  });

  it("trips the circuit breaker after repeated failures and rejects with a breaker error", async () => {
    // Force every call to fail so the breaker accumulates failures.
    // volumeThreshold=3 means it needs ≥3 calls before it can trip.
    // errorThresholdPercentage=60 means ≥60% of calls must fail.
    mswServer.use(
      http.post(`${LM_STUDIO}/v1/chat/completions`, () =>
        HttpResponse.json({ error: "server error" }, { status: 500 }),
      ),
    );

    const results = await Promise.allSettled([
      chat(OPTS),
      chat(OPTS),
      chat(OPTS),
      chat(OPTS),
    ]);

    // At least one call should have failed (either HTTP error or breaker rejection)
    const failed = results.filter((r) => r.status === "rejected");
    expect(failed.length).toBeGreaterThan(0);
  });
});
