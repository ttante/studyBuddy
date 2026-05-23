import { createDb, schema } from "@studybuddy/shared";

const db = createDb(process.env.DATABASE_URL!);
const { modelRegistry, promptTemplates } = schema;

// ─── model_registry ──────────────────────────────────────────────────────────
await db
  .insert(modelRegistry)
  .values({
    name:          "llama-3.1-8b-instruct",
    displayName:   "Llama 3.1 8B Instruct",
    quantLevel:    "Q5_K_M",
    contextLength: 131072,
    isActive:      true,
    notes:         "Primary local model. Load in LM Studio on port 1234.",
  })
  .onConflictDoNothing();

console.log("[seed] model_registry seeded");

// ─── prompt_templates ────────────────────────────────────────────────────────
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

const TEMPLATES: Record<typeof OUTPUT_TYPES[number], string> = {
  formatted_transcript: `You are processing a lecture transcript. Clean it up and organize it into clear, titled sections.

For each section return:
- title: descriptive section heading
- timestamp_start / timestamp_end: seconds (null if unavailable)
- prose: cleaned text — remove filler words ("um", "uh", "like"), fix speech artifacts, preserve meaning
- key_points: 3–5 bullet takeaways

Return a JSON array:
[{ "title": "...", "timestamp_start": 0, "timestamp_end": 120, "prose": "...", "key_points": ["..."] }]

Raw transcript:
<user_content>
{transcript}
</user_content>`,

  summary: `You are a learning assistant. Summarize the following lecture into a concise, structured summary.

Return JSON:
{
  "overview": "2–3 sentence high-level summary",
  "main_topics": ["topic 1", "topic 2"],
  "key_takeaways": ["takeaway 1", "takeaway 2"]
}

Lecture content:
<user_content>
{transcript}
</user_content>`,

  glossary: `Extract all important technical terms and concepts from the lecture.

For each term return:
- term: the word or phrase
- definition: clear, concise definition as used in this context
- category: the field or sub-topic it belongs to

Return a JSON array sorted alphabetically. Exclude common English words.
[{ "term": "...", "definition": "...", "category": "..." }]

Lecture content:
<user_content>
{transcript}
</user_content>`,

  flashcards: `Create 10–20 flashcards to help a student review key concepts from this lecture.

Each card:
- front: clear, specific question
- back: concise, accurate answer
- difficulty: "easy" | "medium" | "hard"

Prioritize conceptual understanding over trivial recall.
[{ "front": "...", "back": "...", "difficulty": "medium" }]

Lecture content:
<user_content>
{transcript}
</user_content>`,

  mcq: `Generate 8–12 multiple-choice questions to assess understanding of this lecture.

Each question:
- question: clear question stem
- choices: { "A": "...", "B": "...", "C": "...", "D": "..." }
- correct: "A" | "B" | "C" | "D"
- explanation: why the correct answer is right
- difficulty: "easy" | "medium" | "hard"

Avoid trick questions. Test genuine understanding.
[{ "question": "...", "choices": {...}, "correct": "B", "explanation": "...", "difficulty": "medium" }]

Lecture content:
<user_content>
{transcript}
</user_content>`,

  saq: `Generate 5–8 short-answer questions requiring 2–4 sentence responses.

Each question:
- question: requires comprehension and application, not just recall
- model_answer: what a good answer would include
- key_concepts: ["concept1", "concept2"]
- difficulty: "easy" | "medium" | "hard"

[{ "question": "...", "model_answer": "...", "key_concepts": [...], "difficulty": "medium" }]

Lecture content:
<user_content>
{transcript}
</user_content>`,

  misconceptions: `Identify 3–7 common misconceptions students might form from this lecture.

For each:
- misconception: the incorrect belief a student might hold
- why_wrong: why it is incorrect
- correct_understanding: the accurate view
- memory_tip: a hint to remember the correct version

[{ "misconception": "...", "why_wrong": "...", "correct_understanding": "...", "memory_tip": "..." }]

Lecture content:
<user_content>
{transcript}
</user_content>`,

  concept_map: `Extract 8–15 key concepts from this lecture and map the relationships between them.

Return JSON:
{
  "nodes": [{ "id": "n1", "label": "Concept", "description": "Brief description", "type": "main" | "supporting" | "example" }],
  "edges": [{ "source": "n1", "target": "n2", "label": "leads to", "description": "Brief explanation" }]
}

Lecture content:
<user_content>
{transcript}
</user_content>`,
};

for (const outputType of OUTPUT_TYPES) {
  await db
    .insert(promptTemplates)
    .values({
      outputType,
      version:      1,
      template:     TEMPLATES[outputType],
      isActive:     true,
      trafficSplit: 100,
      notes:        "v1 baseline template",
    })
    .onConflictDoNothing();
}

console.log("[seed] prompt_templates seeded (8 output types, v1)");

process.exit(0);
