import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface SAQQuestion {
  question: string;
  sample_answer: string;
}

interface Props {
  status: SectionStatus;
  content: { questions: SAQQuestion[] } | null;
}

export function SaqTab({ status, content }: Props) {
  const [revealed, setRevealed] = useState<Set<number>>(new Set());

  if (status === "pending") return <p aria-live="polite">Generating questions…</p>;
  if (status === "error")   return <p role="alert">Question generation failed.</p>;
  if (!content || content.questions.length === 0) return <p aria-live="polite">Generating questions…</p>;

  function toggle(i: number) {
    setRevealed((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  }

  return (
    <ol style={{ listStyle: "none", padding: 0 }}>
      {content.questions.map((q, i) => (
        <li key={i} style={{ marginBottom: "1.5rem" }}>
          <p>
            <span style={{ fontWeight: "bold", marginRight: "0.4rem" }}>{i + 1}.</span>
            {q.question}
          </p>
          <button onClick={() => toggle(i)}>
            {revealed.has(i) ? "Hide answer" : "Show answer"}
          </button>
          {revealed.has(i) && (
            <blockquote style={{ margin: "0.5rem 0 0 1rem", borderLeft: "3px solid #ccc", paddingLeft: "0.75rem" }}>
              {q.sample_answer}
            </blockquote>
          )}
        </li>
      ))}
    </ol>
  );
}
