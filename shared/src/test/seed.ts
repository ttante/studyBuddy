import { type TestDb } from "./db.js";
import * as schema from "../db/schema.js";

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

export type OutputType = (typeof OUTPUT_TYPES)[number];

/**
 * Seeds the minimum data required for generation tests:
 * one active model registry entry and one active prompt template per output type.
 * Safe to call inside a test transaction — everything rolls back after the test.
 */
export async function seedBaseData(db: TestDb): Promise<{
  modelName: string;
  templateIds: Record<string, string>;
}> {
  const [model] = await db
    .insert(schema.modelRegistry)
    .values({
      name:        "test-model",
      displayName: "Test Model",
      isActive:    true,
    })
    .returning();

  const templateIds: Record<string, string> = {};

  for (const outputType of OUTPUT_TYPES) {
    const [tmpl] = await db
      .insert(schema.promptTemplates)
      .values({
        outputType,
        version:  1,
        template: `Generate {transcript} output for: ${outputType}`,
        isActive: true,
      })
      .returning();
    templateIds[outputType] = tmpl.id;
  }

  return { modelName: model.name, templateIds };
}
