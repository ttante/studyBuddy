import { describe, it, expect } from "vitest";
import { validateOutput } from "../schemas.js";
import {
  validFlashcards, validMcq, validSaq, validMisconceptions,
  validConceptMap, validGlossary, validFormattedTranscript, validSummary,
} from "./fixtures.js";

// ─── Happy path: all 8 output types pass with valid input ────────────────────

describe("validateOutput — valid input", () => {
  it("accepts valid flashcards", () => {
    expect(validateOutput("flashcards", validFlashcards).success).toBe(true);
  });

  it("accepts valid mcq", () => {
    expect(validateOutput("mcq", validMcq).success).toBe(true);
  });

  it("accepts valid saq", () => {
    expect(validateOutput("saq", validSaq).success).toBe(true);
  });

  it("accepts valid misconceptions", () => {
    expect(validateOutput("misconceptions", validMisconceptions).success).toBe(true);
  });

  it("accepts valid concept_map", () => {
    expect(validateOutput("concept_map", validConceptMap()).success).toBe(true);
  });

  it("accepts valid glossary", () => {
    expect(validateOutput("glossary", validGlossary).success).toBe(true);
  });

  it("accepts valid formatted_transcript", () => {
    expect(validateOutput("formatted_transcript", validFormattedTranscript).success).toBe(true);
  });

  it("accepts valid summary", () => {
    expect(validateOutput("summary", validSummary).success).toBe(true);
  });
});

// ─── Schema failures ─────────────────────────────────────────────────────────

describe("validateOutput — missing required fields", () => {
  it("rejects flashcards missing 'back'", () => {
    const bad = [{ front: "Q", difficulty: "easy" }];
    const result = validateOutput("flashcards", bad);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain("back");
  });

  it("rejects flashcards with invalid difficulty", () => {
    const bad = [{ front: "Q", back: "A", difficulty: "extreme" }];
    const result = validateOutput("flashcards", bad);
    expect(result.success).toBe(false);
  });

  it("rejects mcq missing 'choices'", () => {
    const bad = [{ question: "Q?", correct: "A", explanation: "E", difficulty: "easy" }];
    const result = validateOutput("mcq", bad);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain("choices");
  });

  it("rejects saq missing 'model_answer'", () => {
    const bad = [{ question: "Q?", key_concepts: ["x"], difficulty: "easy" }];
    const result = validateOutput("saq", bad);
    expect(result.success).toBe(false);
  });

  it("rejects misconceptions missing 'memory_tip'", () => {
    const bad = [{ misconception: "M", why_wrong: "W", correct_understanding: "C" }];
    const result = validateOutput("misconceptions", bad);
    expect(result.success).toBe(false);
  });

  it("rejects concept_map with missing node 'description'", () => {
    const bad = {
      nodes: [{ id: "1", label: "L", type: "main" }],
      edges: [],
    };
    const result = validateOutput("concept_map", bad);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain("description");
  });

  it("rejects concept_map with invalid node type", () => {
    const bad = {
      nodes: [{ id: "1", label: "L", description: "D", type: "unknown" }],
      edges: [],
    };
    const result = validateOutput("concept_map", bad);
    expect(result.success).toBe(false);
  });

  it("rejects glossary missing 'category'", () => {
    const bad = [{ term: "ATP", definition: "Energy currency" }];
    const result = validateOutput("glossary", bad);
    expect(result.success).toBe(false);
  });

  it("rejects formatted_transcript with empty key_points", () => {
    const bad = {
      sections: [{
        title: "Intro", timestamp_start: 0, timestamp_end: 60,
        prose: "Text.", key_points: [],
      }],
    };
    const result = validateOutput("formatted_transcript", bad);
    expect(result.success).toBe(false);
  });

  it("rejects summary missing 'overview'", () => {
    const bad = { main_topics: ["T"], key_takeaways: ["K"] };
    const result = validateOutput("summary", bad);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain("overview");
  });
});

// ─── Minimum-length array enforcement ───────────────────────────────────────

describe("validateOutput — empty arrays rejected", () => {
  it("rejects empty flashcards array", () => {
    expect(validateOutput("flashcards", []).success).toBe(false);
  });

  it("rejects empty glossary array", () => {
    expect(validateOutput("glossary", []).success).toBe(false);
  });

  it("rejects concept_map with fewer than 3 nodes", () => {
    const bad = { nodes: [{ id: "1", label: "L", description: "D", type: "main" }], edges: [] };
    expect(validateOutput("concept_map", bad).success).toBe(false);
  });

  it("rejects formatted_transcript with no sections", () => {
    expect(validateOutput("formatted_transcript", { sections: [] }).success).toBe(false);
  });
});

// ─── Error message format ────────────────────────────────────────────────────

describe("validateOutput — error message format", () => {
  it("returns a non-empty error string on failure", () => {
    const result = validateOutput("flashcards", []);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(typeof result.error).toBe("string");
      expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it("includes field path in error message", () => {
    const bad = [{ front: "", back: "A", difficulty: "easy" }];
    const result = validateOutput("flashcards", bad);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toMatch(/\d+\.front|front/);
  });
});
