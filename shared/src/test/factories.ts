import { type TestDb } from "./db.js";
import * as schema from "../db/schema.js";

type InsertUser           = typeof schema.users.$inferInsert;
type InsertStudyPack      = typeof schema.studyPacks.$inferInsert;
type InsertTranscript     = typeof schema.transcripts.$inferInsert;
type InsertChunk          = typeof schema.chunks.$inferInsert;
type InsertModelRegistry  = typeof schema.modelRegistry.$inferInsert;
type InsertPromptTemplate = typeof schema.promptTemplates.$inferInsert;
type InsertLlmCall        = typeof schema.llmCalls.$inferInsert;
type InsertOutput         = typeof schema.outputs.$inferInsert;
type InsertJob            = typeof schema.jobs.$inferInsert;

let _seq = 0;
function seq() { return ++_seq; }

// ─── users ───────────────────────────────────────────────────────────────────

export async function createUser(db: TestDb, overrides: Partial<InsertUser> = {}) {
  const n = seq();
  const [row] = await db.insert(schema.users).values({
    email:        `test-${n}@example.com`,
    passwordHash: "hashed-password",
    role:         "user",
    ...overrides,
  }).returning();
  return row;
}

// ─── studyPacks ──────────────────────────────────────────────────────────────

export async function createStudyPack(
  db: TestDb,
  userId: string,
  overrides: Partial<InsertStudyPack> = {},
) {
  const n = seq();
  const [row] = await db.insert(schema.studyPacks).values({
    userId,
    title:      `Test Pack ${n}`,
    sourceType: "text",
    ...overrides,
  }).returning();
  return row;
}

// ─── transcripts ─────────────────────────────────────────────────────────────

export async function createTranscript(
  db: TestDb,
  studyPackId: string,
  overrides: Partial<InsertTranscript> = {},
) {
  const [row] = await db.insert(schema.transcripts).values({
    studyPackId,
    content:   "This is a test transcript about machine learning and neural networks.",
    wordCount: 12,
    language:  "en",
    ...overrides,
  }).returning();
  return row;
}

// ─── chunks ──────────────────────────────────────────────────────────────────

export async function createChunk(
  db: TestDb,
  transcriptId: string,
  studyPackId: string,
  overrides: Partial<InsertChunk> = {},
) {
  const n = seq();
  const [row] = await db.insert(schema.chunks).values({
    transcriptId,
    studyPackId,
    content:    `Chunk ${n}: neural networks learn by adjusting weights.`,
    tokenCount: 10,
    chunkIndex: n,
    ...overrides,
  }).returning();
  return row;
}

// ─── modelRegistry ───────────────────────────────────────────────────────────

export async function createModelRegistryEntry(
  db: TestDb,
  overrides: Partial<InsertModelRegistry> = {},
) {
  const [row] = await db.insert(schema.modelRegistry).values({
    name:        "test-model",
    displayName: "Test Model",
    isActive:    true,
    ...overrides,
  }).returning();
  return row;
}

// ─── promptTemplates ─────────────────────────────────────────────────────────

export async function createPromptTemplate(
  db: TestDb,
  outputType: string,
  overrides: Partial<InsertPromptTemplate> = {},
) {
  const [row] = await db.insert(schema.promptTemplates).values({
    outputType,
    version:  1,
    template: `Generate {transcript} output for type: ${outputType}`,
    isActive: true,
    ...overrides,
  }).returning();
  return row;
}

// ─── llmCalls ────────────────────────────────────────────────────────────────

export async function createLlmCall(
  db: TestDb,
  studyPackId: string,
  model: string,
  overrides: Partial<InsertLlmCall> = {},
) {
  const [row] = await db.insert(schema.llmCalls).values({
    studyPackId,
    outputType:  "flashcards",
    model,
    temperature: 0.4,
    promptHash:  "abc123",
    prompt:      "Generate flashcards from the transcript.",
    status:      "pending",
    callType:    "generation",
    attempt:     1,
    ...overrides,
  }).returning();
  return row;
}

// ─── outputs ─────────────────────────────────────────────────────────────────

export async function createOutput(
  db: TestDb,
  studyPackId: string,
  overrides: Partial<InsertOutput> = {},
) {
  const [row] = await db.insert(schema.outputs).values({
    studyPackId,
    type:    "flashcards",
    content: { cards: [] },
    status:  "done",
    ...overrides,
  }).returning();
  return row;
}

// ─── jobs ────────────────────────────────────────────────────────────────────

export async function createJob(
  db: TestDb,
  studyPackId: string,
  overrides: Partial<InsertJob> = {},
) {
  const [row] = await db.insert(schema.jobs).values({
    studyPackId,
    queue:  "ingest",
    stage:  "ingest",
    status: "pending",
    ...overrides,
  }).returning();
  return row;
}
