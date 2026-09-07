import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface GlossaryEntry {
  term: string;
  definition: string;
}

interface Props {
  status: SectionStatus;
  content: { terms: GlossaryEntry[] } | null;
}

export function GlossaryTab({ status, content }: Props) {
  const [sortAZ, setSortAZ] = useState(true);

  if (status === "pending") {
    return <p aria-live="polite">Generating glossary…</p>;
  }

  if (status === "error") {
    return <p role="alert">Glossary generation failed.</p>;
  }

  if (!content) {
    return <p aria-live="polite">Generating glossary…</p>;
  }

  const terms = sortAZ
    ? [...content.terms].sort((a, b) => a.term.localeCompare(b.term))
    : content.terms;

  return (
    <div>
      <div style={{ marginBottom: "0.75rem" }}>
        <button
          aria-pressed={sortAZ}
          onClick={() => setSortAZ((v) => !v)}
        >
          {sortAZ ? "Sorted A–Z" : "Original order"}
        </button>
      </div>

      <dl>
        {terms.map((entry) => (
          <div key={entry.term} style={{ marginBottom: "1rem" }}>
            <dt style={{ fontWeight: "bold" }}>{entry.term}</dt>
            <dd style={{ margin: 0 }}>{entry.definition}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
