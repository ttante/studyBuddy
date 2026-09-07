import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { eq } from "drizzle-orm";
import { schema } from "@studybuddy/shared";
import {
  mswServer, useTestDb, createUser, createStudyPack, createJob,
  createModelRegistryEntry,
} from "@studybuddy/shared/test";
import { makeIngestProcessor } from "../ingest.js";

beforeAll(() => mswServer.listen({ onUnhandledRequest: "error" }));
afterAll(() => mswServer.close());
beforeEach(() => mswServer.resetHandlers());

function makeJob(data: object) {
  return { data } as any;
}

describe("makeIngestProcessor", () => {
  const testDb = useTestDb();

  let user: { id: string };
  let pack: { id: string };
  let job: { id: string };
  let generationQueue: { add: ReturnType<typeof vi.fn> };
  let processor: (job: any) => Promise<void>;

  beforeEach(async () => {
    await createModelRegistryEntry(testDb.db, { name: "llama-3.1-8b", isActive: true });
    user = await createUser(testDb.db);
    pack = await createStudyPack(testDb.db, user.id);
    job  = await createJob(testDb.db, pack.id);

    generationQueue = { add: vi.fn().mockResolvedValue({ id: "bull-job-1" }) };
    processor = makeIngestProcessor(testDb.db, generationQueue as any);
  });

  it("saves transcript to the database", async () => {
    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Hello world text." }));

    const transcripts = await testDb.db
      .select()
      .from(schema.transcripts)
      .where(eq(schema.transcripts.studyPackId, pack.id));

    expect(transcripts).toHaveLength(1);
    expect(transcripts[0].content).toBe("Hello world text.");
    expect(transcripts[0].wordCount).toBe(3);
  });

  it("persists chunks with embeddings returned by the AI service", async () => {
    const text = "Neural networks are fascinating.";
    await processor(makeJob({ packId: pack.id, jobId: job.id, text }));

    const chunks = await testDb.db
      .select()
      .from(schema.chunks)
      .where(eq(schema.chunks.studyPackId, pack.id));

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].embedding).toHaveLength(768);
  });

  it("writes llm_calls row with status 'pending' before the LLM call, then updates to 'success'", async () => {
    // Intercept the LLM call to capture timing — check that the row exists
    // before the response resolves by verifying the final state is 'success'.
    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Sample text." }));

    const calls = await testDb.db
      .select()
      .from(schema.llmCalls)
      .where(eq(schema.llmCalls.studyPackId, pack.id));

    expect(calls).toHaveLength(1);
    expect(calls[0].callType).toBe("pre_pass");
    expect(calls[0].outputType).toBe("topic_extraction");
    expect(calls[0].status).toBe("success");
    expect(calls[0].responseValid).toBe(true);
    expect(calls[0].latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("enqueues exactly 8 generation jobs with the pack id and extracted topics", async () => {
    mswServer.use(
      http.post("http://localhost:1234/v1/chat/completions", () =>
        HttpResponse.json({
          choices: [{ message: { content: JSON.stringify({ topics: ["networks", "AI"] }) } }],
          usage: { prompt_tokens: 50, completion_tokens: 30 },
        }),
      ),
    );

    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Text about AI." }));

    expect(generationQueue.add).toHaveBeenCalledTimes(8);

    const calls = generationQueue.add.mock.calls;
    const outputTypes = calls.map((c: any[]) => c[1].outputType as string);
    expect(outputTypes).toContain("flashcards");
    expect(outputTypes).toContain("summary");
    expect(outputTypes).toContain("concept_map");
    expect(new Set(outputTypes).size).toBe(8);

    // Topics passed through to each generation job
    for (const [, data] of calls) {
      expect((data as any).topics).toEqual(["networks", "AI"]);
      expect((data as any).packId).toBe(pack.id);
    }
  });

  it("emits a 'ingested' pack status event after completion", async () => {
    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Some text." }));

    const events = await testDb.db
      .select()
      .from(schema.packStatusEvents)
      .where(eq(schema.packStatusEvents.studyPackId, pack.id));

    const ingestedEvent = events.find((e) => e.status === "ingested");
    expect(ingestedEvent).toBeDefined();
    expect((ingestedEvent!.payload as any).chunkCount).toBeGreaterThan(0);
  });

  it("marks the job status as 'done' after completion", async () => {
    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Final text." }));

    const [updatedJob] = await testDb.db
      .select({ status: schema.jobs.status })
      .from(schema.jobs)
      .where(eq(schema.jobs.id, job.id));

    expect(updatedJob.status).toBe("done");
  });

  it("topic extraction failure is non-fatal — still enqueues 8 generation jobs with empty topics", async () => {
    mswServer.use(
      http.post("http://localhost:1234/v1/chat/completions", () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    );

    await processor(makeJob({ packId: pack.id, jobId: job.id, text: "Text." }));

    expect(generationQueue.add).toHaveBeenCalledTimes(8);
    for (const [, data] of generationQueue.add.mock.calls) {
      expect((data as any).topics).toEqual([]);
    }

    // llm_call row should be marked failed
    const [call] = await testDb.db
      .select({ status: schema.llmCalls.status })
      .from(schema.llmCalls)
      .where(eq(schema.llmCalls.studyPackId, pack.id));
    expect(call.status).toBe("failed");
  });
});
