import type { OutputType } from "./schemas.js";

interface RuleResult {
  passed: boolean;
  violations: string[];
}

export function ruleCheck(outputType: OutputType, data: unknown): RuleResult {
  const violations: string[] = [];

  switch (outputType) {
    case "flashcards": {
      const cards = data as { front: string; back: string }[];
      if (cards.length < 10) violations.push(`Too few flashcards: ${cards.length} (need ≥10)`);
      if (cards.length > 20) violations.push(`Too many flashcards: ${cards.length} (need ≤20)`);
      const fronts = cards.map((c) => c.front.toLowerCase().trim());
      const dupes = fronts.filter((f, i) => fronts.indexOf(f) !== i);
      if (dupes.length) violations.push(`Duplicate fronts: ${[...new Set(dupes)].join(", ")}`);
      break;
    }
    case "mcq": {
      const qs = data as { question: string }[];
      if (qs.length < 8)  violations.push(`Too few MCQs: ${qs.length} (need ≥8)`);
      if (qs.length > 12) violations.push(`Too many MCQs: ${qs.length} (need ≤12)`);
      break;
    }
    case "saq": {
      const qs = data as unknown[];
      if (qs.length < 5) violations.push(`Too few SAQs: ${qs.length} (need ≥5)`);
      if (qs.length > 8) violations.push(`Too many SAQs: ${qs.length} (need ≤8)`);
      break;
    }
    case "misconceptions": {
      const items = data as unknown[];
      if (items.length < 3) violations.push(`Too few misconceptions: ${items.length} (need ≥3)`);
      if (items.length > 7) violations.push(`Too many misconceptions: ${items.length} (need ≤7)`);
      break;
    }
    case "concept_map": {
      const cm = data as { nodes: { id: string }[]; edges: { source: string; target: string }[] };
      if (cm.nodes.length < 8)  violations.push(`Too few nodes: ${cm.nodes.length} (need ≥8)`);
      if (cm.nodes.length > 15) violations.push(`Too many nodes: ${cm.nodes.length} (need ≤15)`);
      const nodeIds = new Set(cm.nodes.map((n) => n.id));
      for (const e of cm.edges) {
        if (!nodeIds.has(e.source)) violations.push(`Edge references unknown source node: ${e.source}`);
        if (!nodeIds.has(e.target)) violations.push(`Edge references unknown target node: ${e.target}`);
      }
      break;
    }
    case "glossary": {
      const terms = data as { term: string }[];
      if (terms.length < 1) violations.push("Glossary is empty");
      break;
    }
    case "formatted_transcript": {
      const ft = data as { sections: unknown[] };
      if (!ft.sections?.length) violations.push("No sections in formatted transcript");
      break;
    }
    case "summary": {
      const s = data as { overview: string; main_topics: string[]; key_takeaways: string[] };
      if (!s.overview)          violations.push("Missing overview");
      if (!s.main_topics?.length)    violations.push("No main_topics");
      if (!s.key_takeaways?.length)  violations.push("No key_takeaways");
      break;
    }
  }

  return { passed: violations.length === 0, violations };
}
