import { Job, Queue } from "bullmq";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { createDb, schema, QUEUES, QUEUE_CONFIGS, redisConnectionFromUrl } from "@studybuddy/shared";
import { chat } from "../llm.js";

const AI_SERVICE_URL = (process.env.AI_SERVICE_URL ?? "http://localhost:8000").replace(/\/$/, "");

const OUTPUT_TYPES = [
  "formatted_transcript",
  "summary",
  "glossary",
  "flashcards",
  "mcq",
  "saq",
  "misconceptions",
  "concept_map",
] as const;

async function fetchJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export function makeIngestProcessor(db: ReturnType<typeof createDb>, generationQueue: Queue) {
  return async function ingestProcessor(job: Job) {
    const { packId, jobId, text } = job.data as {
      packId: string;
      jobId:  string;
      text:   string;
    };

    const heartbeat = setInterval(async () => {
      await db
        .update(schema.jobs)
        .set({ heartbeatAt: new Date() })
        .where(eq(schema.jobs.id, jobId));
    }, 30_000);

    try {
      // ── 1. Save transcript ────────────────────────────────────────────────
      const [transcript] = await db
        .insert(schema.transcripts)
        .values({
          studyPackId: packId,
          content:     text,
          wordCount:   text.split(/\s+/).length,
          language:    "en",
        })
        .returning({ id: schema.transcripts.id });

      // ── 2. Chunk ─────────────────────────────────────────────────────────
      const { chunks } = await fetchJson<{ chunks: { content: string; token_count: number }[] }>(
        `${AI_SERVICE_URL}/chunk`,
        { text },
      );

      // ── 3. Embed chunks ───────────────────────────────────────────────────
      const { embeddings } = await fetchJson<{ embeddings: number[][] }>(
        `${AI_SERVICE_URL}/embed`,
        { texts: chunks.map((c) => c.content) },
      );

      // ── 4. Persist chunks + embeddings ───────────────────────────────────
      for (let i = 0; i < chunks.length; i++) {
        await db.insert(schema.chunks).values({
          transcriptId: transcript.id,
          studyPackId:  packId,
          content:      chunks[i].content,
          tokenCount:   chunks[i].token_count,
          chunkIndex:   i,
          embedding:    embeddings[i],
        });
      }

      // ── 5. Topic extraction pre-pass ─────────────────────────────────────
      const [activeModel] = await db
        .select({ name: schema.modelRegistry.name })
        .from(schema.modelRegistry)
        .where(eq(schema.modelRegistry.isActive, true))
        .limit(1);

      const topicPrompt = [
        "Extract the main topics from this text.",
        'Return JSON only, no commentary: {"topics": ["topic1", "topic2", ...]}',
        "",
        "Text:",
        text.slice(0, 4000),
      ].join("\n");

      const promptHash = createHash("sha256").update(topicPrompt).digest("hex").slice(0, 16);

      const [llmCallRow] = await db
        .insert(schema.llmCalls)
        .values({
          studyPackId:  packId,
          jobId,
          outputType:   "topic_extraction",
          model:        activeModel.name,
          temperature:  0.1,
          promptHash,
          prompt:       topicPrompt,
          status:       "pending",
          callType:     "pre_pass",
        })
        .returning({ id: schema.llmCalls.id });

      let topics: string[] = [];
      const t0 = Date.now();

      try {
        const result = await chat({
          model:       activeModel.name,
          messages:    [{ role: "user", content: topicPrompt }],
          temperature: 0.1,
          maxTokens:   512,
        });

        const parsed = JSON.parse(result.content) as { topics?: string[] };
        topics = parsed.topics ?? [];

        await db
          .update(schema.llmCalls)
          .set({
            response:         result.content,
            responseValid:    true,
            status:           "success",
            latencyMs:        Date.now() - t0,
            promptTokens:     result.promptTokens,
            completionTokens: result.completionTokens,
          })
          .where(eq(schema.llmCalls.id, llmCallRow.id));
      } catch (err) {
        console.error("[ingest] topic extraction failed (continuing):", err);
        await db
          .update(schema.llmCalls)
          .set({
            status:        "failed",
            latencyMs:     Date.now() - t0,
            responseValid: false,
          })
          .where(eq(schema.llmCalls.id, llmCallRow.id));
      }

      // ── 6. Enqueue 8 generation jobs ─────────────────────────────────────
      for (const outputType of OUTPUT_TYPES) {
        await generationQueue.add("generate", {
          packId,
          outputType,
          topics,
          transcriptId: transcript.id,
        });
      }

      // ── 7. Mark ingest job done + emit status event ───────────────────────
      await db
        .update(schema.jobs)
        .set({ status: "done", updatedAt: new Date() })
        .where(eq(schema.jobs.id, jobId));

      await db.insert(schema.packStatusEvents).values({
        studyPackId: packId,
        status:      "ingested",
        payload:     { chunkCount: chunks.length, topicCount: topics.length },
      });

      console.log(
        `[ingest] pack ${packId} — ${chunks.length} chunks, ${topics.length} topics, 8 generation jobs queued`,
      );
    } finally {
      clearInterval(heartbeat);
    }
  };
}
