import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface Flashcard {
  front: string;
  back: string;
}

interface Props {
  status: SectionStatus;
  content: { cards: Flashcard[] } | null;
}

export function FlashcardsTab({ status, content }: Props) {
  const [index, setIndex]   = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (status === "pending") {
    return <p aria-live="polite">Generating flashcards…</p>;
  }

  if (status === "error") {
    return <p role="alert">Flashcard generation failed.</p>;
  }

  if (!content || content.cards.length === 0) {
    return <p aria-live="polite">Generating flashcards…</p>;
  }

  const { cards } = content;
  const card = cards[index];

  function prev() {
    setIndex((i) => Math.max(0, i - 1));
    setFlipped(false);
  }

  function next() {
    setIndex((i) => Math.min(cards.length - 1, i + 1));
    setFlipped(false);
  }

  return (
    <div>
      <p aria-live="polite">
        Card {index + 1} of {cards.length}
      </p>

      <div
        role="button"
        aria-label={flipped ? "Show question" : "Show answer"}
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setFlipped((f) => !f); }}
        style={{
          cursor: "pointer",
          border: "1px solid #ccc",
          borderRadius: 8,
          padding: "2rem",
          minHeight: 120,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1.1rem",
          background: flipped ? "#f0f7ff" : "#fff",
          transition: "background 0.2s",
          marginBottom: "1rem",
        }}
      >
        {flipped ? card.back : card.front}
      </div>

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button onClick={prev} disabled={index === 0} aria-label="Previous card">
          Previous
        </button>
        <button onClick={next} disabled={index === cards.length - 1} aria-label="Next card">
          Next
        </button>
      </div>
    </div>
  );
}
