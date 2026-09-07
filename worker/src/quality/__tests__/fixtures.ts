/** Minimal valid fixtures for each output type. */

export const validFlashcards = Array.from({ length: 10 }, (_, i) => ({
  front:      `Question ${i + 1}`,
  back:       `Answer ${i + 1}`,
  difficulty: "medium" as const,
}));

export const validMcq = Array.from({ length: 8 }, (_, i) => ({
  question:    `Question ${i + 1}?`,
  choices:     { A: "Choice A", B: "Choice B", C: "Choice C", D: "Choice D" },
  correct:     "A" as const,
  explanation: `Explanation ${i + 1}`,
  difficulty:  "medium" as const,
}));

export const validSaq = Array.from({ length: 5 }, (_, i) => ({
  question:     `Short answer question ${i + 1}?`,
  model_answer: `Model answer ${i + 1}`,
  key_concepts: ["concept"],
  difficulty:   "medium" as const,
}));

export const validMisconceptions = Array.from({ length: 3 }, (_, i) => ({
  misconception:         `Misconception ${i + 1}`,
  why_wrong:             `Why it is wrong ${i + 1}`,
  correct_understanding: `Correct understanding ${i + 1}`,
  memory_tip:            `Memory tip ${i + 1}`,
}));

export function validConceptMap(nodeCount = 8) {
  const nodes = Array.from({ length: nodeCount }, (_, i) => ({
    id:          `node-${i}`,
    label:       `Node ${i}`,
    description: `Description ${i}`,
    type:        "main" as const,
  }));
  return { nodes, edges: [] };
}

export const validGlossary = [{ term: "ATP", definition: "Adenosine triphosphate", category: "biology" }];

export const validFormattedTranscript = {
  sections: [{
    title:           "Introduction",
    timestamp_start: 0,
    timestamp_end:   120,
    prose:           "This section introduces the topic.",
    key_points:      ["Key point one", "Key point two"],
  }],
};

export const validSummary = {
  overview:      "An overview of the lecture content.",
  main_topics:   ["Topic A", "Topic B"],
  key_takeaways: ["Takeaway one", "Takeaway two"],
};
