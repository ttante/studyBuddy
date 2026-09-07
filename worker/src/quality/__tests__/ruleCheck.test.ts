import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { ruleCheck } from "../ruleCheck.js";
import {
  validFlashcards, validMcq, validSaq, validMisconceptions,
  validConceptMap, validGlossary, validFormattedTranscript, validSummary,
} from "./fixtures.js";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeCards(n: number, uniqueFronts = true) {
  return Array.from({ length: n }, (_, i) => ({
    front: uniqueFronts ? `Question ${i}` : "Same front",
    back:  `Answer ${i}`,
    difficulty: "medium" as const,
  }));
}

function makeMcq(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    question: `Q${i}?`, choices: { A: "A", B: "B", C: "C", D: "D" },
    correct: "A" as const, explanation: "E", difficulty: "medium" as const,
  }));
}

function makeSaq(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    question: `Q${i}?`, model_answer: "A", key_concepts: ["x"],
    difficulty: "medium" as const,
  }));
}

function makeMisconceptions(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    misconception: `M${i}`, why_wrong: "W",
    correct_understanding: "C", memory_tip: "T",
  }));
}

// ─── flashcards ───────────────────────────────────────────────────────────────

describe("ruleCheck — flashcards", () => {
  it("passes with exactly 10 cards", () => {
    expect(ruleCheck("flashcards", makeCards(10)).passed).toBe(true);
  });

  it("passes with exactly 20 cards", () => {
    expect(ruleCheck("flashcards", makeCards(20)).passed).toBe(true);
  });

  it("fails with 9 cards (too few)", () => {
    const result = ruleCheck("flashcards", makeCards(9));
    expect(result.passed).toBe(false);
    expect(result.violations[0]).toMatch(/Too few/);
  });

  it("fails with 21 cards (too many)", () => {
    const result = ruleCheck("flashcards", makeCards(21));
    expect(result.passed).toBe(false);
    expect(result.violations[0]).toMatch(/Too many/);
  });

  it("fails with duplicate fronts", () => {
    const cards = makeCards(10, false);
    const result = ruleCheck("flashcards", cards);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes("Duplicate"))).toBe(true);
  });

  it("reports both count violation and duplicate simultaneously", () => {
    const cards = makeCards(5, false); // too few AND duplicates
    const result = ruleCheck("flashcards", cards);
    expect(result.violations.length).toBeGreaterThanOrEqual(2);
  });

  it("passes the full valid fixture", () => {
    expect(ruleCheck("flashcards", validFlashcards).passed).toBe(true);
  });

  it("property: arrays of length 10–20 with unique fronts always pass", () => {
    fc.assert(
      fc.property(fc.integer({ min: 10, max: 20 }), (n) => {
        return ruleCheck("flashcards", makeCards(n)).passed === true;
      }),
    );
  });

  it("property: arrays outside 10–20 always fail the count check", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.integer({ min: 0, max: 9 }), fc.integer({ min: 21, max: 50 })),
        (n) => {
          const result = ruleCheck("flashcards", makeCards(n));
          return result.violations.some((v) => v.includes("few") || v.includes("many"));
        },
      ),
    );
  });
});

// ─── mcq ─────────────────────────────────────────────────────────────────────

describe("ruleCheck — mcq", () => {
  it("passes with exactly 8 questions", () => {
    expect(ruleCheck("mcq", makeMcq(8)).passed).toBe(true);
  });

  it("passes with exactly 12 questions", () => {
    expect(ruleCheck("mcq", makeMcq(12)).passed).toBe(true);
  });

  it("fails with 7 (too few)", () => {
    expect(ruleCheck("mcq", makeMcq(7)).passed).toBe(false);
    expect(ruleCheck("mcq", makeMcq(7)).violations[0]).toMatch(/Too few/);
  });

  it("fails with 13 (too many)", () => {
    expect(ruleCheck("mcq", makeMcq(13)).passed).toBe(false);
  });

  it("passes the full valid fixture", () => {
    expect(ruleCheck("mcq", validMcq).passed).toBe(true);
  });

  it("property: 8–12 always passes", () => {
    fc.assert(
      fc.property(fc.integer({ min: 8, max: 12 }), (n) =>
        ruleCheck("mcq", makeMcq(n)).passed === true,
      ),
    );
  });
});

// ─── saq ─────────────────────────────────────────────────────────────────────

describe("ruleCheck — saq", () => {
  it("passes with 5 questions", () => {
    expect(ruleCheck("saq", makeSaq(5)).passed).toBe(true);
  });

  it("passes with 8 questions", () => {
    expect(ruleCheck("saq", makeSaq(8)).passed).toBe(true);
  });

  it("fails with 4 (too few)", () => {
    expect(ruleCheck("saq", makeSaq(4)).passed).toBe(false);
  });

  it("fails with 9 (too many)", () => {
    expect(ruleCheck("saq", makeSaq(9)).passed).toBe(false);
  });

  it("passes the full valid fixture", () => {
    expect(ruleCheck("saq", validSaq).passed).toBe(true);
  });

  it("property: 5–8 always passes", () => {
    fc.assert(
      fc.property(fc.integer({ min: 5, max: 8 }), (n) =>
        ruleCheck("saq", makeSaq(n)).passed === true,
      ),
    );
  });
});

// ─── misconceptions ───────────────────────────────────────────────────────────

describe("ruleCheck — misconceptions", () => {
  it("passes with 3 items", () => {
    expect(ruleCheck("misconceptions", makeMisconceptions(3)).passed).toBe(true);
  });

  it("passes with 7 items", () => {
    expect(ruleCheck("misconceptions", makeMisconceptions(7)).passed).toBe(true);
  });

  it("fails with 2 (too few)", () => {
    expect(ruleCheck("misconceptions", makeMisconceptions(2)).passed).toBe(false);
  });

  it("fails with 8 (too many)", () => {
    expect(ruleCheck("misconceptions", makeMisconceptions(8)).passed).toBe(false);
  });

  it("passes the full valid fixture", () => {
    expect(ruleCheck("misconceptions", validMisconceptions).passed).toBe(true);
  });

  it("property: 3–7 always passes", () => {
    fc.assert(
      fc.property(fc.integer({ min: 3, max: 7 }), (n) =>
        ruleCheck("misconceptions", makeMisconceptions(n)).passed === true,
      ),
    );
  });
});

// ─── concept_map ─────────────────────────────────────────────────────────────

describe("ruleCheck — concept_map", () => {
  it("passes with 8 nodes and no edges", () => {
    expect(ruleCheck("concept_map", validConceptMap(8)).passed).toBe(true);
  });

  it("passes with 15 nodes", () => {
    expect(ruleCheck("concept_map", validConceptMap(15)).passed).toBe(true);
  });

  it("fails with 7 nodes (too few)", () => {
    const result = ruleCheck("concept_map", validConceptMap(7));
    expect(result.passed).toBe(false);
    expect(result.violations[0]).toMatch(/Too few nodes/);
  });

  it("fails with 16 nodes (too many)", () => {
    expect(ruleCheck("concept_map", validConceptMap(16)).passed).toBe(false);
  });

  it("fails when edge references unknown source", () => {
    const cm = {
      ...validConceptMap(8),
      edges: [{ source: "nonexistent", target: "node-0", label: "L", description: "D" }],
    };
    const result = ruleCheck("concept_map", cm);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes("source"))).toBe(true);
  });

  it("fails when edge references unknown target", () => {
    const cm = {
      ...validConceptMap(8),
      edges: [{ source: "node-0", target: "nonexistent", label: "L", description: "D" }],
    };
    const result = ruleCheck("concept_map", cm);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes("target"))).toBe(true);
  });

  it("passes with valid edges between existing nodes", () => {
    const cm = validConceptMap(8);
    cm.edges = [{ source: "node-0", target: "node-1", label: "relates to", description: "D" }];
    expect(ruleCheck("concept_map", cm).passed).toBe(true);
  });

  it("property: node count 8–15 with no edges always passes", () => {
    fc.assert(
      fc.property(fc.integer({ min: 8, max: 15 }), (n) =>
        ruleCheck("concept_map", validConceptMap(n)).passed === true,
      ),
    );
  });
});

// ─── glossary ─────────────────────────────────────────────────────────────────

describe("ruleCheck — glossary", () => {
  it("passes with one term", () => {
    expect(ruleCheck("glossary", validGlossary).passed).toBe(true);
  });

  it("passes with many terms", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      term: `Term ${i}`, definition: "D", category: "C",
    }));
    expect(ruleCheck("glossary", many).passed).toBe(true);
  });

  it("fails with empty glossary", () => {
    const result = ruleCheck("glossary", []);
    expect(result.passed).toBe(false);
    expect(result.violations[0]).toMatch(/empty/i);
  });
});

// ─── formatted_transcript ─────────────────────────────────────────────────────

describe("ruleCheck — formatted_transcript", () => {
  it("passes with at least one section", () => {
    expect(ruleCheck("formatted_transcript", validFormattedTranscript).passed).toBe(true);
  });

  it("fails with no sections", () => {
    expect(ruleCheck("formatted_transcript", { sections: [] }).passed).toBe(false);
  });

  it("fails when sections is missing", () => {
    expect(ruleCheck("formatted_transcript", {}).passed).toBe(false);
  });
});

// ─── summary ─────────────────────────────────────────────────────────────────

describe("ruleCheck — summary", () => {
  it("passes with all fields present", () => {
    expect(ruleCheck("summary", validSummary).passed).toBe(true);
  });

  it("fails with missing overview", () => {
    const bad = { ...validSummary, overview: "" };
    const result = ruleCheck("summary", bad);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes("overview"))).toBe(true);
  });

  it("fails with empty main_topics", () => {
    const bad = { ...validSummary, main_topics: [] };
    expect(ruleCheck("summary", bad).passed).toBe(false);
  });

  it("fails with empty key_takeaways", () => {
    const bad = { ...validSummary, key_takeaways: [] };
    expect(ruleCheck("summary", bad).passed).toBe(false);
  });
});
