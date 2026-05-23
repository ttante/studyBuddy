import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  bigserial,
  jsonb,
  timestamp,
  doublePrecision,
  index,
  unique,
  customType,
} from "drizzle-orm/pg-core";

const vector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions: number };
}>({
  dataType(config) {
    return `vector(${config?.dimensions ?? 768})`;
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: unknown): number[] {
    return String(value)
      .slice(1, -1)
      .split(",")
      .map(Number);
  },
});

// ─── 1. users ────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id:           uuid("id").primaryKey().defaultRandom(),
  email:        text("email").unique().notNull(),
  passwordHash: text("password_hash").notNull(),
  role:         text("role").notNull().default("user"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt:  timestamp("last_login_at", { withTimezone: true }),
});

// ─── 2. refresh_tokens ───────────────────────────────────────────────────────
export const refreshTokens = pgTable("refresh_tokens", {
  id:        uuid("id").primaryKey().defaultRandom(),
  userId:    uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revoked:   boolean("revoked").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 3. model_registry ───────────────────────────────────────────────────────
export const modelRegistry = pgTable("model_registry", {
  id:            uuid("id").primaryKey().defaultRandom(),
  name:          text("name").unique().notNull(),
  displayName:   text("display_name").notNull(),
  quantLevel:    text("quant_level"),
  contextLength: integer("context_length"),
  isActive:      boolean("is_active").notNull().default(true),
  notes:         text("notes"),
  createdAt:     timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 4. study_packs ──────────────────────────────────────────────────────────
export const studyPacks = pgTable("study_packs", {
  id:         uuid("id").primaryKey().defaultRandom(),
  userId:     uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title:      text("title").notNull(),
  sourceType: text("source_type").notNull(),
  sourceUrl:  text("source_url"),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 5. pack_status_events ───────────────────────────────────────────────────
export const packStatusEvents = pgTable("pack_status_events", {
  id:           bigserial("id", { mode: "number" }).primaryKey(),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  status:       text("status").notNull(),
  payload:      jsonb("payload"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 6. pack_summaries ───────────────────────────────────────────────────────
export const packSummaries = pgTable("pack_summaries", {
  packId:       uuid("pack_id").primaryKey().references(() => studyPacks.id),
  userId:       uuid("user_id").notNull(),
  title:        text("title").notNull(),
  sourceType:   text("source_type").notNull(),
  status:       text("status").notNull(),
  sectionCount: integer("section_count").notNull().default(0),
  doneCount:    integer("done_count").notNull().default(0),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt:    timestamp("updated_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("pack_summaries_user_updated_idx").on(table.userId, table.updatedAt),
]);

// ─── 7. jobs ─────────────────────────────────────────────────────────────────
export const jobs = pgTable("jobs", {
  id:           uuid("id").primaryKey().defaultRandom(),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  queue:        text("queue").notNull(),
  stage:        text("stage").notNull(),
  status:       text("status").notNull().default("pending"),
  attemptCount: integer("attempt_count").notNull().default(0),
  heartbeatAt:  timestamp("heartbeat_at", { withTimezone: true }),
  bullJobId:    text("bull_job_id"),
  error:        text("error"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 8. dlq ──────────────────────────────────────────────────────────────────
export const dlq = pgTable("dlq", {
  id:           uuid("id").primaryKey().defaultRandom(),
  jobId:        uuid("job_id").references(() => jobs.id),
  studyPackId:  uuid("study_pack_id").references(() => studyPacks.id),
  queue:        text("queue").notNull(),
  payload:      jsonb("payload").notNull(),
  error:        text("error").notNull(),
  traceback:    text("traceback"),
  replayedAt:   timestamp("replayed_at", { withTimezone: true }),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 9. transcripts ──────────────────────────────────────────────────────────
export const transcripts = pgTable("transcripts", {
  id:           uuid("id").primaryKey().defaultRandom(),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  content:      text("content").notNull(),
  wordCount:    integer("word_count"),
  language:     text("language"),
  durationSec:  integer("duration_sec"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 10. chunks ──────────────────────────────────────────────────────────────
// HNSW and GIN indexes added as raw SQL in migration (not expressible in Drizzle schema API)
export const chunks = pgTable("chunks", {
  id:           uuid("id").primaryKey().defaultRandom(),
  transcriptId: uuid("transcript_id").notNull().references(() => transcripts.id, { onDelete: "cascade" }),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  content:      text("content").notNull(),
  tokenCount:   integer("token_count").notNull(),
  chunkIndex:   integer("chunk_index").notNull(),
  embedding:    vector("embedding", { dimensions: 768 }),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 11. prompt_templates ────────────────────────────────────────────────────
export const promptTemplates = pgTable("prompt_templates", {
  id:           uuid("id").primaryKey().defaultRandom(),
  outputType:   text("output_type").notNull(),
  version:      integer("version").notNull(),
  template:     text("template").notNull(),
  isActive:     boolean("is_active").notNull().default(false),
  trafficSplit: integer("traffic_split").notNull().default(0),
  notes:        text("notes"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("prompt_templates_output_type_version_unq").on(table.outputType, table.version),
]);

// ─── 12. prompt_experiments ──────────────────────────────────────────────────
export const promptExperiments = pgTable("prompt_experiments", {
  id:               uuid("id").primaryKey().defaultRandom(),
  outputType:       text("output_type").notNull(),
  templateVersionA: integer("template_version_a").notNull(),
  templateVersionB: integer("template_version_b").notNull(),
  sampleCount:      integer("sample_count").notNull().default(0),
  meanScoreA:       doublePrecision("mean_score_a"),
  meanScoreB:       doublePrecision("mean_score_b"),
  winner:           text("winner"),
  concludedAt:      timestamp("concluded_at", { withTimezone: true }),
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 13. llm_calls ───────────────────────────────────────────────────────────
export const llmCalls = pgTable("llm_calls", {
  id:               uuid("id").primaryKey().defaultRandom(),
  studyPackId:      uuid("study_pack_id").notNull().references(() => studyPacks.id),
  jobId:            uuid("job_id").references(() => jobs.id),
  outputType:       text("output_type").notNull(),
  promptTemplateId: uuid("prompt_template_id").references(() => promptTemplates.id),
  model:            text("model").notNull().references(() => modelRegistry.name),
  temperature:      doublePrecision("temperature").notNull(),
  promptHash:       text("prompt_hash").notNull(),
  prompt:           text("prompt").notNull(),
  response:         text("response"),
  responseValid:    boolean("response_valid"),
  status:           text("status").notNull().default("pending"),
  latencyMs:        integer("latency_ms"),
  promptTokens:     integer("prompt_tokens"),
  completionTokens: integer("completion_tokens"),
  attempt:          integer("attempt").notNull().default(1),
  callType:         text("call_type").notNull().default("generation"),
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 14. outputs ─────────────────────────────────────────────────────────────
export const outputs = pgTable("outputs", {
  id:           uuid("id").primaryKey().defaultRandom(),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  llmCallId:    uuid("llm_call_id").references(() => llmCalls.id),
  type:         text("type").notNull(),
  content:      jsonb("content").notNull(),
  status:       text("status").notNull().default("pending"),
  error:        text("error"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("outputs_study_pack_id_type_unq").on(table.studyPackId, table.type),
]);

// ─── 15. quality_scores ──────────────────────────────────────────────────────
export const qualityScores = pgTable("quality_scores", {
  id:         uuid("id").primaryKey().defaultRandom(),
  outputId:   uuid("output_id").notNull().references(() => outputs.id, { onDelete: "cascade" }),
  llmCallId:  uuid("llm_call_id").references(() => llmCalls.id),
  evaluator:  text("evaluator").notNull(),
  score:      doublePrecision("score"),
  passed:     boolean("passed").notNull(),
  details:    jsonb("details"),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 16. embeddings ──────────────────────────────────────────────────────────
// HNSW index added as raw SQL in migration
export const embeddings = pgTable("embeddings", {
  id:           uuid("id").primaryKey().defaultRandom(),
  studyPackId:  uuid("study_pack_id").notNull().references(() => studyPacks.id, { onDelete: "cascade" }),
  outputId:     uuid("output_id").references(() => outputs.id, { onDelete: "cascade" }),
  itemIndex:    integer("item_index").notNull(),
  contentHash:  text("content_hash").notNull(),
  embedding:    vector("embedding", { dimensions: 768 }),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ─── 17. audit_log ───────────────────────────────────────────────────────────
export const auditLog = pgTable("audit_log", {
  id:         bigserial("id", { mode: "number" }).primaryKey(),
  userId:     uuid("user_id").references(() => users.id),
  entityType: text("entity_type").notNull(),
  entityId:   uuid("entity_id"),
  action:     text("action").notNull(),
  payload:    jsonb("payload"),
  ipAddress:  text("ip_address"),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
