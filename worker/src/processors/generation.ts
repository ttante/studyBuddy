import { Job } from "bullmq";
import { eq, sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { createDb, schema } from "@studybuddy/shared";
import { chat } from "../llm.js";
import { retrieve } from "../retrieval.js";
import { publishSectionEvent } from "../pubsub.js";
import { validateOutput, OutputType } from "../quality/schemas.js";
import { ruleCheck } from "../quality/ruleCheck.js";

const TEMPERATURES: Record<string, number> = {
  formatted_transcript: 0.3,
  glossary:             0.2,
  mcq:                  0.2,
  misconceptions:       0.3,
  saq:                  0.4,
  flashcards:           0.4,
  concept_map:          0.4,
  summary:              0.65,
};

const AI_SERVICE_URL = (process.env.AI_SERVICE_URL ?? "http://localhost:8000").replace(/\/$/, "");

async function embedTexts(texts: string[]): Promise<number[][]> {
  const res = await fetch(`${AI_SERVICE_URL}/embed`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ texts }),
  });
  if (!res.ok) throw new Error(`embed failed: ${res.status}`);
  return ((await res.json()) as { embeddings: number[][] }).embeddings;
}

function buildPrompt(template: string, context: string, topics: string[]): string {
  const topicsNote = topics.length
    ? `Topic context: ${JSON.stringify(topics)}\n\n`
    : "";
  return topicsNote + template.replace("{transcript}", context);
}

function extractJson(raw: string): unknown {
  // Strip markdown code fences if present
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonStr = fenceMatch ? fenceMatch[1] : raw.trim();
  return JSON.parse(jsonStr);
}

type Db = ReturnType<typeof createDb>;

export function makeGenerationProcessor(db: Db) {
  return async function generationProcessor(job: Job) {
    const { packId, outputType, topics, transcriptId } = job.data as {
      packId:       string;
      outputType:   string;
      topics:       string[];
      transcriptId: string;
    };

    const heartbeat = setInterval(async () => {
      // Generation jobs don't have a dedicated jobs row per output type in this ticket;
      // heartbeat is a no-op placeholder until TICKET-015 adds per-section job rows.
    }, 30_000);

    try {
      // ── Fetch active model + prompt template ─────────────────────────────
      const [activeModel] = await db
        .select({ name: schema.modelRegistry.name })
        .from(schema.modelRegistry)
        .where(eq(schema.modelRegistry.isActive, true))
        .limit(1);

      const [template] = await db
        .select({ id: schema.promptTemplates.id, template: schema.promptTemplates.template })
        .from(schema.promptTemplates)
        .where(eq(schema.promptTemplates.outputType, outputType))
        .where(eq(schema.promptTemplates.isActive, true))
        .limit(1);

      if (!template) throw new Error(`No active prompt template for output type: ${outputType}`);

      // ── Retrieve context chunks ───────────────────────────────────────────
      const chunks = await retrieve(db, packId, outputType, embedTexts);
      const context = chunks.map((c) => c.content).join("\n\n");

      const temperature = TEMPERATURES[outputType] ?? 0.3;

      // ── Generation loop with retry on validation failure (max 3 attempts) ─
      let finalContent: unknown = null;
      let lastError = "";
      let lastRawResponse = "";
      let lastPromptTokens = 0;
      let lastCompletionTokens = 0;
      let lastLatencyMs = 0;
      let succeeded = false;

      for (let attempt = 1; attempt <= 3; attempt++) {
        const promptText = attempt === 1
          ? buildPrompt(template.template, context, topics)
          : buildPrompt(template.template, context, topics) +
            `\n\n[Previous attempt failed validation. Error: ${lastError}. Return ONLY valid JSON.]`;

        const promptHash = createHash("sha256").update(promptText).digest("hex").slice(0, 16);

        const [llmCallRow] = await db
          .insert(schema.llmCalls)
          .values({
            studyPackId:      packId,
            outputType,
            promptTemplateId: template.id,
            model:            activeModel.name,
            temperature,
            promptHash,
            prompt:           promptText,
            status:           "pending",
            callType:         "generation",
            attempt,
          })
          .returning({ id: schema.llmCalls.id });

        const t0 = Date.now();
        try {
          const result = await chat({
            model:       activeModel.name,
            messages:    [{ role: "user", content: promptText }],
            temperature,
            maxTokens:   2048,
          });

          lastRawResponse    = result.content;
          lastPromptTokens   = result.promptTokens;
          lastCompletionTokens = result.completionTokens;
          lastLatencyMs      = Date.now() - t0;

          // Parse JSON
          let parsed: unknown;
          try {
            parsed = extractJson(result.content);
          } catch {
            lastError = "Response is not valid JSON";
            await db.update(schema.llmCalls).set({
              response: result.content, responseValid: false, status: "failed",
              latencyMs: lastLatencyMs, promptTokens: lastPromptTokens,
              completionTokens: lastCompletionTokens,
            }).where(eq(schema.llmCalls.id, llmCallRow.id));
            continue;
          }

          // Stage 1: Zod schema validation
          const validation = validateOutput(outputType as OutputType, parsed);
          if (!validation.success) {
            lastError = validation.error;
            await db.update(schema.llmCalls).set({
              response: result.content, responseValid: false, status: "failed",
              latencyMs: lastLatencyMs, promptTokens: lastPromptTokens,
              completionTokens: lastCompletionTokens,
            }).where(eq(schema.llmCalls.id, llmCallRow.id));
            continue;
          }

          // Stage 4: deterministic rule checks
          const rules = ruleCheck(outputType as OutputType, parsed);
          if (!rules.passed) {
            lastError = rules.violations.join("; ");
            await db.update(schema.llmCalls).set({
              response: result.content, responseValid: false, status: "failed",
              latencyMs: lastLatencyMs, promptTokens: lastPromptTokens,
              completionTokens: lastCompletionTokens,
            }).where(eq(schema.llmCalls.id, llmCallRow.id));
            continue;
          }

          // All checks passed
          await db.update(schema.llmCalls).set({
            response: result.content, responseValid: true, status: "success",
            latencyMs: lastLatencyMs, promptTokens: lastPromptTokens,
            completionTokens: lastCompletionTokens,
          }).where(eq(schema.llmCalls.id, llmCallRow.id));

          finalContent = parsed;
          succeeded = true;
          break;

        } catch (err) {
          lastLatencyMs = Date.now() - t0;
          lastError = err instanceof Error ? err.message : String(err);
          await db.update(schema.llmCalls).set({
            responseValid: false, status: "failed",
            latencyMs: lastLatencyMs,
          }).where(eq(schema.llmCalls.id, llmCallRow.id));
        }
      }

      // ── Upsert output row ─────────────────────────────────────────────────
      const outputStatus = succeeded ? "done" : "error";
      await db
        .insert(schema.outputs)
        .values({
          studyPackId: packId,
          type:        outputType,
          content:     (finalContent ?? {}) as Record<string, unknown>,
          status:      outputStatus,
          error:       succeeded ? null : lastError,
        })
        .onConflictDoUpdate({
          target:  [schema.outputs.studyPackId, schema.outputs.type],
          set:     {
            content: (finalContent ?? {}) as Record<string, unknown>,
            status:  outputStatus,
            error:   succeeded ? null : lastError,
          },
        });

      // ── Update pack_summaries ─────────────────────────────────────────────
      await db.execute(sql`
        INSERT INTO pack_summaries (pack_id, user_id, title, source_type, status, section_count, done_count, created_at, updated_at)
        SELECT
          sp.id,
          sp.user_id,
          sp.title,
          sp.source_type,
          CASE WHEN agg.cnt >= 8 THEN 'done' ELSE 'generating' END,
          8,
          agg.cnt,
          sp.created_at,
          now()
        FROM study_packs sp
        CROSS JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt
          FROM outputs o
          WHERE o.study_pack_id = sp.id
            AND o.status IN ('done', 'error')
        ) AS agg
        WHERE sp.id = ${packId}
        ON CONFLICT (pack_id) DO UPDATE SET
          done_count = EXCLUDED.done_count,
          status     = EXCLUDED.status,
          updated_at = now()
      `);

      // Count completed outputs and publish SSE event
      const doneRows = await db.execute<{ cnt: string }>(sql`
        SELECT COUNT(*) AS cnt FROM outputs
        WHERE study_pack_id = ${packId} AND status IN ('done', 'error')
      `);
      const progress = parseInt(
        (doneRows as unknown as { cnt: string }[])[0]?.cnt ?? "0",
        10,
      );

      await publishSectionEvent(packId, {
        type:     outputType,
        status:   succeeded ? "done" : "error",
        progress,
      });

      console.log(
        `[generation] pack=${packId} type=${outputType} status=${succeeded ? "ok" : "failed"} progress=${progress}/8`,
      );
    } finally {
      clearInterval(heartbeat);
    }
  };
}
