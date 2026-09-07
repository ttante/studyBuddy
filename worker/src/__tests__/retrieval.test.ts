import { describe, it, expect, vi } from "vitest";
import * as fc from "fast-check";
import { rrfMerge, RETRIEVAL_QUERIES, retrieve, type Chunk } from "../retrieval.js";
import {
  useTestDb, createUser, createStudyPack, createTranscript, createChunk,
} from "@studybuddy/shared/test";

// ─── rrfMerge — pure unit tests ───────────────────────────────────────────────

function makeMap(entries: { id: string; rank: number }[]): Map<string, { chunk: Chunk; rank: number }> {
  return new Map(entries.map(({ id, rank }) => [
    id,
    { chunk: { id, content: `content-${id}`, chunkIndex: rank }, rank },
  ]));
}

describe("rrfMerge", () => {
  it("returns chunks from semantic results when keyword is empty", () => {
    const sem = makeMap([{ id: "a", rank: 1 }, { id: "b", rank: 2 }]);
    const kw  = new Map();
    const result = rrfMerge(sem, kw);
    expect(result.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("returns chunks from keyword results when semantic is empty", () => {
    const sem = new Map();
    const kw  = makeMap([{ id: "x", rank: 1 }, { id: "y", rank: 2 }]);
    const result = rrfMerge(sem, kw);
    expect(result.map((c) => c.id)).toEqual(["x", "y"]);
  });

  it("deduplicates chunks that appear in both lists", () => {
    const sem = makeMap([{ id: "shared", rank: 1 }, { id: "sem-only", rank: 2 }]);
    const kw  = makeMap([{ id: "shared", rank: 1 }, { id: "kw-only",  rank: 2 }]);
    const result = rrfMerge(sem, kw);
    const ids = result.map((c) => c.id);
    expect(ids).toContain("shared");
    expect(ids.filter((id) => id === "shared")).toHaveLength(1);
  });

  it("ranks a chunk appearing in both lists higher than one appearing in only one", () => {
    const sem = makeMap([{ id: "both", rank: 1 }, { id: "sem-only", rank: 2 }]);
    const kw  = makeMap([{ id: "both", rank: 1 }]);
    const result = rrfMerge(sem, kw);
    expect(result[0].id).toBe("both");
  });

  it("computes RRF score correctly for k=60", () => {
    // chunk 'a' is rank 1 in sem only → score = 1/(60+1) = 0.016393...
    // chunk 'b' is rank 1 in kw only  → score = 1/(60+1) = 0.016393...
    // chunk 'c' is rank 1 in sem AND rank 1 in kw → score = 2/(60+1) = 0.032786...
    const sem = makeMap([{ id: "c", rank: 1 }, { id: "a", rank: 2 }]);
    const kw  = makeMap([{ id: "c", rank: 1 }, { id: "b", rank: 2 }]);
    const result = rrfMerge(sem, kw);
    expect(result[0].id).toBe("c"); // highest combined score
  });

  it("limits output to 20 chunks even when inputs are larger", () => {
    const sem = makeMap(Array.from({ length: 25 }, (_, i) => ({ id: `s${i}`, rank: i + 1 })));
    const kw  = makeMap(Array.from({ length: 25 }, (_, i) => ({ id: `k${i}`, rank: i + 1 })));
    expect(rrfMerge(sem, kw).length).toBeLessThanOrEqual(20);
  });

  it("property: result never contains duplicate IDs", () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 30 }), { minLength: 0, maxLength: 20 }).map((ranks) =>
          makeMap(ranks.map((r, i) => ({ id: `id-${i % 15}`, rank: r + 1 }))),
        ),
        fc.array(fc.nat({ max: 30 }), { minLength: 0, maxLength: 20 }).map((ranks) =>
          makeMap(ranks.map((r, i) => ({ id: `id-${i % 15}`, rank: r + 1 }))),
        ),
        (sem, kw) => {
          const result = rrfMerge(sem, kw);
          const ids = result.map((c) => c.id);
          return ids.length === new Set(ids).size;
        },
      ),
    );
  });

  it("property: result length never exceeds 20", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        (semCount, kwCount) => {
          const sem = makeMap(Array.from({ length: semCount }, (_, i) => ({ id: `s${i}`, rank: i + 1 })));
          const kw  = makeMap(Array.from({ length: kwCount  }, (_, i) => ({ id: `k${i}`, rank: i + 1 })));
          return rrfMerge(sem, kw).length <= 20;
        },
      ),
    );
  });
});

// ─── RETRIEVAL_QUERIES — query routing ───────────────────────────────────────

describe("RETRIEVAL_QUERIES", () => {
  const outputTypes = ["flashcards", "glossary", "mcq", "saq", "misconceptions", "concept_map", "summary"];

  it("has a non-empty query string for each hybrid-search output type", () => {
    for (const type of outputTypes) {
      expect(RETRIEVAL_QUERIES[type], `missing query for ${type}`).toBeTruthy();
    }
  });

  it("has an empty string for formatted_transcript (not used in hybrid search)", () => {
    expect(RETRIEVAL_QUERIES["formatted_transcript"]).toBe("");
  });
});

// ─── retrieve — integration tests with real test DB ──────────────────────────

describe("retrieve — formatted_transcript", () => {
  const ctx = useTestDb();

  it("returns all chunks in chunk_index order", async () => {
    const user  = await createUser(ctx.db);
    const pack  = await createStudyPack(ctx.db, user.id);
    const trans = await createTranscript(ctx.db, pack.id);

    await createChunk(ctx.db, trans.id, pack.id, { chunkIndex: 2, content: "third" });
    await createChunk(ctx.db, trans.id, pack.id, { chunkIndex: 0, content: "first" });
    await createChunk(ctx.db, trans.id, pack.id, { chunkIndex: 1, content: "second" });

    const embedFn = vi.fn();
    const chunks = await retrieve(ctx.db, pack.id, "formatted_transcript", embedFn);

    expect(chunks.map((c) => c.content)).toEqual(["first", "second", "third"]);
    expect(embedFn).not.toHaveBeenCalled();
  });
});

describe("retrieve — hybrid search output types", () => {
  const ctx = useTestDb();

  it("calls embedFn exactly once with the output type's query string", async () => {
    const user  = await createUser(ctx.db);
    const pack  = await createStudyPack(ctx.db, user.id);
    const trans = await createTranscript(ctx.db, pack.id);
    await createChunk(ctx.db, trans.id, pack.id);

    const embedFn = vi.fn().mockResolvedValue([Array(768).fill(0)]);
    await retrieve(ctx.db, pack.id, "flashcards", embedFn);

    expect(embedFn).toHaveBeenCalledOnce();
    expect(embedFn).toHaveBeenCalledWith([RETRIEVAL_QUERIES["flashcards"]]);
  });

  it("returns at most 20 chunks", async () => {
    const user  = await createUser(ctx.db);
    const pack  = await createStudyPack(ctx.db, user.id);
    const trans = await createTranscript(ctx.db, pack.id);

    for (let i = 0; i < 25; i++) {
      await createChunk(ctx.db, trans.id, pack.id, { chunkIndex: i });
    }

    const embedFn = vi.fn().mockResolvedValue([Array(768).fill(0)]);
    const chunks = await retrieve(ctx.db, pack.id, "flashcards", embedFn);
    expect(chunks.length).toBeLessThanOrEqual(20);
  });

  it("uses a fallback query for unknown output types", async () => {
    const user  = await createUser(ctx.db);
    const pack  = await createStudyPack(ctx.db, user.id);
    const trans = await createTranscript(ctx.db, pack.id);
    await createChunk(ctx.db, trans.id, pack.id);

    const embedFn = vi.fn().mockResolvedValue([Array(768).fill(0)]);
    await retrieve(ctx.db, pack.id, "unknown_type", embedFn);

    expect(embedFn).toHaveBeenCalledWith(["key concepts main ideas"]);
  });
});
