import { sql } from "drizzle-orm";
import { createDb } from "@studybuddy/shared";

export interface Chunk {
  id:        string;
  content:   string;
  chunkIndex: number;
}

// Per-output-type retrieval query strings used for semantic + keyword search.
export const RETRIEVAL_QUERIES: Record<string, string> = {
  flashcards:    "key facts concepts definitions important terms",
  glossary:      "technical terms jargon definitions vocabulary",
  mcq:           "important concepts principles facts to test understanding",
  saq:           "concepts requiring explanation application analysis",
  misconceptions:"common errors misconceptions counterintuitive counterexamples",
  concept_map:   "main concepts relationships connections central ideas",
  summary:       "main points key arguments overview important findings",
  formatted_transcript: "", // not used — always returns all chunks in order
};

type Db = ReturnType<typeof createDb>;

async function semanticSearch(
  db: Db,
  studyPackId: string,
  queryEmbedding: number[],
  limit = 20,
): Promise<Map<string, { chunk: Chunk; rank: number }>> {
  const vecLiteral = `[${queryEmbedding.join(",")}]`;

  const rows = await db.execute<{ id: string; content: string; chunk_index: number }>(sql`
    SELECT id, content, chunk_index
    FROM chunks
    WHERE study_pack_id = ${studyPackId}
    ORDER BY embedding <=> ${vecLiteral}::vector
    LIMIT ${limit}
  `);

  const result = new Map<string, { chunk: Chunk; rank: number }>();
  (rows as unknown as { id: string; content: string; chunk_index: number }[]).forEach((row, i) => {
    result.set(row.id, {
      chunk: { id: row.id, content: row.content, chunkIndex: row.chunk_index },
      rank:  i + 1,
    });
  });
  return result;
}

async function keywordSearch(
  db: Db,
  studyPackId: string,
  query: string,
  limit = 20,
): Promise<Map<string, { chunk: Chunk; rank: number }>> {
  const rows = await db.execute<{ id: string; content: string; chunk_index: number }>(sql`
    SELECT id, content, chunk_index
    FROM chunks
    WHERE study_pack_id = ${studyPackId}
      AND to_tsvector('english', content) @@ plainto_tsquery('english', ${query})
    ORDER BY ts_rank(to_tsvector('english', content), plainto_tsquery('english', ${query})) DESC
    LIMIT ${limit}
  `);

  const result = new Map<string, { chunk: Chunk; rank: number }>();
  (rows as unknown as { id: string; content: string; chunk_index: number }[]).forEach((row, i) => {
    result.set(row.id, {
      chunk: { id: row.id, content: row.content, chunkIndex: row.chunk_index },
      rank:  i + 1,
    });
  });
  return result;
}

// Reciprocal Rank Fusion: score = Σ 1/(k + rank_i), k=60 is standard.
export function rrfMerge(
  semResults: Map<string, { chunk: Chunk; rank: number }>,
  kwResults:  Map<string, { chunk: Chunk; rank: number }>,
  k = 60,
): Chunk[] {
  const scores = new Map<string, { chunk: Chunk; score: number }>();

  for (const { chunk, rank } of semResults.values()) {
    scores.set(chunk.id, { chunk, score: 1 / (k + rank) });
  }
  for (const { chunk, rank } of kwResults.values()) {
    const existing = scores.get(chunk.id);
    if (existing) {
      existing.score += 1 / (k + rank);
    } else {
      scores.set(chunk.id, { chunk, score: 1 / (k + rank) });
    }
  }

  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((e) => e.chunk);
}

async function allChunksInOrder(db: Db, studyPackId: string): Promise<Chunk[]> {
  const rows = await db.execute<{ id: string; content: string; chunk_index: number }>(sql`
    SELECT id, content, chunk_index
    FROM chunks
    WHERE study_pack_id = ${studyPackId}
    ORDER BY chunk_index ASC
  `);
  return (rows as unknown as { id: string; content: string; chunk_index: number }[])
    .map((r) => ({ id: r.id, content: r.content, chunkIndex: r.chunk_index }));
}

export async function retrieve(
  db: Db,
  studyPackId: string,
  outputType: string,
  embedFn: (texts: string[]) => Promise<number[][]>,
): Promise<Chunk[]> {
  if (outputType === "formatted_transcript") {
    return allChunksInOrder(db, studyPackId);
  }

  const query = RETRIEVAL_QUERIES[outputType] ?? "key concepts main ideas";

  const [queryEmbedding] = await embedFn([query]);

  const [semResults, kwResults] = await Promise.all([
    semanticSearch(db, studyPackId, queryEmbedding),
    keywordSearch(db, studyPackId, query),
  ]);

  return rrfMerge(semResults, kwResults);
}
