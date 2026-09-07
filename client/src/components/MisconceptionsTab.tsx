import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface MisconceptionItem {
  misconception: string;
  correction: string;
}

interface Props {
  status: SectionStatus;
  content: { items: MisconceptionItem[] } | null;
}

export function MisconceptionsTab({ status, content }: Props) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  if (status === "pending") return <p aria-live="polite">Generating misconceptions…</p>;
  if (status === "error")   return <p role="alert">Misconception generation failed.</p>;
  if (!content || content.items.length === 0) return <p aria-live="polite">Generating misconceptions…</p>;

  function toggle(i: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  }

  return (
    <ul style={{ listStyle: "none", padding: 0 }}>
      {content.items.map((item, i) => {
        const open = expanded.has(i);
        return (
          <li
            key={i}
            style={{
              marginBottom: "1rem",
              border: "1px solid #e0e0e0",
              borderRadius: 6,
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "0.75rem 1rem", background: "#fff8f0" }}>
              <p style={{ margin: 0, fontStyle: "italic" }}>"{item.misconception}"</p>
              <button
                onClick={() => toggle(i)}
                aria-expanded={open}
                style={{ marginTop: "0.5rem", fontSize: "0.875rem" }}
              >
                {open ? "Hide correction" : "Why it's wrong"}
              </button>
            </div>
            {open && (
              <div style={{ padding: "0.75rem 1rem", background: "#f0fff4", borderTop: "1px solid #e0e0e0" }}>
                <p style={{ margin: 0 }}>{item.correction}</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
