import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { eq, and } from "drizzle-orm";
import { schema } from "@studybuddy/shared";
import {
  mswServer, useTestDb, createUser, createStudyPack, createTranscript, createChunk,
  seedBaseData,
} from "@studybuddy/shared/test";
import {
  validFlashcards, validSummary, validGlossary, validMcq, validSaq,
  validMisconceptions, validConceptMap, validFormattedTranscript,
} from "../../quality/__tests__/fixtures.js";
import { makeGenerationProcessor } from "../generation.js";

// ── Mock Redis pub/sub so tests never need a real Redis connection ─────────────
vi.mock("../../pubsub.js", () => ({
  publishSectionEvent: vi.fn().mockResolvedValue(undefined),
}));

// Import the mock so we can assert on it
import { publishSectionEvent } from "../../pubsub.js";
const publishSpy = vi.mocked(publishSectionEvent);

// ── MSW ───────────────────────────────────────────────────────────────────────
beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
afterAll(() => mswServer.close());
beforeEach(() => {
  mswServer.resetHandlers();
  publishSpy.mockClear();
});

function makeJob(data: object) {
  return { data } as any;
}

function lmStudioHandler(content: unknown) {
  return http.post("http://localhost:1234/v1/chat/completions", () =>
    HttpResponse.json({
      choices: [{ message: { content: JSON.stringify(content) } }],
      usage:   { prompt_tokens: 80, completion_tokens: 200 },
    }),
  );
}

describe("makeGenerationProcessor", () => {
  const testDb = useTestDb();

  let user: { id: string };
  let pack: { id: string };
  let transcript: { id: string };
  let processor: (job: any) => Promise<void>;

  beforeEach(async () => {
    await seedBaseData(testDb.db);
    user      = await createUser(testDb.db);
    pack      = await createStudyPack(testDb.db, user.id);
    transcript = await createTranscript(testDb.db, pack.id);
    // Seed at least one chunk so retrieval has content to work with
    await createChunk(testDb.db, transcript.id, pack.id);
    processor = makeGenerationProcessor(testDb.db);
  });

  it("writes output row with status 'done' after a successful generation", async () => {
    mswServer.use(lmStudioHandler(validFlashcards));

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    const [output] = await testDb.db
      .select()
      .from(schema.outputs)
      .where(and(eq(schema.outputs.studyPackId, pack.id), eq(schema.outputs.type, "flashcards")));

    expect(output).toBeDefined();
    expect(output.status).toBe("done");
    expect(output.error).toBeNull();
  });

  it("writes llm_calls row with status 'pending' before the LLM call fires", async () => {
    let pendingRowAtCallTime: typeof schema.llmCalls.$inferSelect | undefined;

    mswServer.use(
      http.post("http://localhost:1234/v1/chat/completions", async () => {
        // This handler runs in the same process — we can read the transaction-wrapped DB.
        const rows = await testDb.db
          .select()
          .from(schema.llmCalls)
          .where(eq(schema.llmCalls.studyPackId, pack.id));
        pendingRowAtCallTime = rows.find((r) => r.status === "pending");
        return HttpResponse.json({
          choices: [{ message: { content: JSON.stringify(validFlashcards) } }],
          usage:   { prompt_tokens: 80, completion_tokens: 200 },
        });
      }),
    );

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    expect(pendingRowAtCallTime).toBeDefined();
    expect(pendingRowAtCallTime!.status).toBe("pending");
    expect(pendingRowAtCallTime!.callType).toBe("generation");
  });

  it("retries on validation failure and appends error hint to the second prompt", async () => {
    let callCount = 0;
    const prompts: string[] = [];

    mswServer.use(
      http.post("http://localhost:1234/v1/chat/completions", async ({ request }) => {
        callCount++;
        const body = await request.json() as { messages: { content: string }[] };
        prompts.push(body.messages[0].content);
        // First call returns invalid JSON (will fail schema validation)
        // Second call returns valid flashcards
        const content = callCount === 1 ? "not valid json at all" : JSON.stringify(validFlashcards);
        return HttpResponse.json({
          choices: [{ message: { content } }],
          usage:   { prompt_tokens: 50, completion_tokens: 20 },
        });
      }),
    );

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    expect(callCount).toBe(2);
    expect(prompts[1]).toMatch(/Previous attempt failed validation/);
    expect(prompts[1]).toMatch(/Return ONLY valid JSON/);

    // Final output should be 'done' (second attempt succeeded)
    const [output] = await testDb.db
      .select({ status: schema.outputs.status })
      .from(schema.outputs)
      .where(and(eq(schema.outputs.studyPackId, pack.id), eq(schema.outputs.type, "flashcards")));
    expect(output.status).toBe("done");
  });

  it("marks output 'error' and records last error after all 3 attempts fail", async () => {
    mswServer.use(
      http.post("http://localhost:1234/v1/chat/completions", () =>
        HttpResponse.json({ error: "overloaded" }, { status: 503 }),
      ),
    );

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    const [output] = await testDb.db
      .select()
      .from(schema.outputs)
      .where(and(eq(schema.outputs.studyPackId, pack.id), eq(schema.outputs.type, "flashcards")));

    expect(output.status).toBe("error");
    expect(output.error).toBeTruthy();
  });

  it("upserts output — second run for the same type overwrites the first", async () => {
    mswServer.use(lmStudioHandler(validFlashcards));

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));
    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    const outputs = await testDb.db
      .select()
      .from(schema.outputs)
      .where(and(eq(schema.outputs.studyPackId, pack.id), eq(schema.outputs.type, "flashcards")));

    expect(outputs).toHaveLength(1); // upsert, not duplicate
  });

  it("publishes an SSE section event with the correct output type and progress", async () => {
    mswServer.use(lmStudioHandler(validFlashcards));

    await processor(makeJob({ packId: pack.id, outputType: "flashcards", topics: [], transcriptId: transcript.id }));

    expect(publishSpy).toHaveBeenCalledOnce();
    const [calledPackId, event] = publishSpy.mock.calls[0];
    expect(calledPackId).toBe(pack.id);
    expect(event.type).toBe("flashcards");
    expect(event.status).toBe("done");
    expect(typeof event.progress).toBe("number");
  });

  it("updates pack_summaries with done_count after each section completes", async () => {
    mswServer.use(lmStudioHandler(validSummary));

    await processor(makeJob({ packId: pack.id, outputType: "summary", topics: [], transcriptId: transcript.id }));

    const summaries = await testDb.db.execute<{ done_count: number }>(
      `SELECT done_count FROM pack_summaries WHERE pack_id = '${pack.id}'` as any,
    );
    // At least 1 completed output after one run
    expect((summaries as any)[0]?.done_count).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ["summary",              validSummary],
    ["glossary",             validGlossary],
    ["mcq",                  validMcq],
    ["saq",                  validSaq],
    ["misconceptions",       validMisconceptions],
    ["concept_map",          validConceptMap()],
    ["formatted_transcript", validFormattedTranscript],
  ])("generates '%s' output successfully end-to-end", async (outputType, fixture) => {
    mswServer.use(lmStudioHandler(fixture));

    await processor(makeJob({ packId: pack.id, outputType, topics: [], transcriptId: transcript.id }));

    const [output] = await testDb.db
      .select({ status: schema.outputs.status })
      .from(schema.outputs)
      .where(and(eq(schema.outputs.studyPackId, pack.id), eq(schema.outputs.type, outputType)));

    expect(output.status).toBe("done");
  });
});
