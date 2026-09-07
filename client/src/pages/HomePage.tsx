import { useState, useId } from "react";
import { useNavigate } from "react-router-dom";
import { ingest, ApiError } from "../api/client.js";
import { usePackStore } from "../store/packStore.js";

const MAX_CHARS = 100_000;
const WARN_THRESHOLD = 90_000;

// Dev-only placeholder user — auth is TICKET-027
const DEV_USER_ID = "00000000-0000-0000-0000-000000000001";

export function HomePage() {
  const [text, setText]     = useState("");
  const [error, setError]   = useState<string | null>(null);
  const navigate             = useNavigate();
  const { isSubmitting, setSubmitting, setPack } = usePackStore();
  const textareaId = useId();

  const charCount  = text.length;
  const overLimit  = charCount > MAX_CHARS;
  const nearLimit  = charCount >= WARN_THRESHOLD;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (overLimit || isSubmitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const { packId, jobId } = await ingest({ text, userId: DEV_USER_ID });
      setPack(
        { id: packId, title: text.slice(0, 80).trim(), sourceType: "text", status: "pending", createdAt: new Date().toISOString() },
        jobId,
      );
      navigate(`/pack/${packId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1>studyBuddy</h1>
      <p>Paste a lecture transcript, notes, or article and get flashcards, quizzes, and more.</p>

      <form onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor={textareaId}>Paste your text</label>
          <textarea
            id={textareaId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste text here…"
            rows={12}
            style={{ width: "100%", boxSizing: "border-box", marginTop: "0.5rem" }}
            aria-describedby="char-count"
            aria-invalid={overLimit}
          />
        </div>

        <div id="char-count" style={{ color: overLimit ? "red" : nearLimit ? "orange" : "inherit" }}>
          {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
          {overLimit && " — text is too long"}
        </div>

        {error && (
          <div role="alert" style={{ color: "red", marginTop: "0.5rem" }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={overLimit || isSubmitting || charCount === 0}
          style={{ marginTop: "1rem" }}
        >
          {isSubmitting ? "Generating…" : "Generate study pack"}
        </button>
      </form>
    </main>
  );
}
