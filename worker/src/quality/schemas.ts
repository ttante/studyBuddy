import { z } from "zod";

const difficulty = z.enum(["easy", "medium", "hard"]);

export const OUTPUT_SCHEMAS = {
  formatted_transcript: z.object({
    sections: z.array(z.object({
      title:           z.string().min(1),
      timestamp_start: z.number().nullable(),
      timestamp_end:   z.number().nullable(),
      prose:           z.string().min(1),
      key_points:      z.array(z.string()).min(1).max(10),
    })).min(1),
  }),

  summary: z.object({
    overview:       z.string().min(1),
    main_topics:    z.array(z.string()).min(1),
    key_takeaways:  z.array(z.string()).min(1),
  }),

  glossary: z.array(z.object({
    term:       z.string().min(1),
    definition: z.string().min(1),
    category:   z.string().min(1),
  })).min(1),

  flashcards: z.array(z.object({
    front:      z.string().min(1),
    back:       z.string().min(1),
    difficulty,
  })).min(5),

  mcq: z.array(z.object({
    question:    z.string().min(1),
    choices:     z.object({ A: z.string(), B: z.string(), C: z.string(), D: z.string() }),
    correct:     z.enum(["A", "B", "C", "D"]),
    explanation: z.string().min(1),
    difficulty,
  })).min(3),

  saq: z.array(z.object({
    question:     z.string().min(1),
    model_answer: z.string().min(1),
    key_concepts: z.array(z.string()).min(1),
    difficulty,
  })).min(3),

  misconceptions: z.array(z.object({
    misconception:         z.string().min(1),
    why_wrong:             z.string().min(1),
    correct_understanding: z.string().min(1),
    memory_tip:            z.string().min(1),
  })).min(1),

  concept_map: z.object({
    nodes: z.array(z.object({
      id:          z.string().min(1),
      label:       z.string().min(1),
      description: z.string().min(1),
      type:        z.enum(["main", "supporting", "example"]),
    })).min(3),
    edges: z.array(z.object({
      source:      z.string().min(1),
      target:      z.string().min(1),
      label:       z.string().min(1),
      description: z.string().min(1),
    })),
  }),
} as const;

export type OutputType = keyof typeof OUTPUT_SCHEMAS;

export function validateOutput(
  outputType: OutputType,
  raw: unknown,
): { success: true; data: unknown } | { success: false; error: string } {
  const schema = OUTPUT_SCHEMAS[outputType];
  if (!schema) return { success: false, error: `Unknown output type: ${outputType}` };

  const result = schema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    error: result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; "),
  };
}
