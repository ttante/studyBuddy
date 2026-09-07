import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface MCQQuestion {
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

interface Props {
  status: SectionStatus;
  content: { questions: MCQQuestion[] } | null;
}

export function McqTab({ status, content }: Props) {
  const [index, setIndex]    = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore]    = useState(0);
  const [done, setDone]      = useState(false);

  if (status === "pending") return <p aria-live="polite">Generating questions…</p>;
  if (status === "error")   return <p role="alert">Question generation failed.</p>;
  if (!content || content.questions.length === 0) return <p aria-live="polite">Generating questions…</p>;

  const { questions } = content;

  if (done) {
    return (
      <div>
        <h2>Score: {score} / {questions.length}</h2>
        <p>{score === questions.length ? "Perfect score!" : `You got ${score} out of ${questions.length} correct.`}</p>
      </div>
    );
  }

  const q = questions[index];
  const answered = selected !== null;
  const isCorrect = selected === q.correct_index;

  function choose(i: number) {
    if (answered) return;
    setSelected(i);
    if (i === q.correct_index) setScore((s) => s + 1);
  }

  function next() {
    if (index + 1 >= questions.length) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
    }
  }

  return (
    <div>
      <p>Question {index + 1} of {questions.length}</p>
      <p style={{ fontWeight: "bold" }}>{q.question}</p>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend className="sr-only">Options</legend>
        {q.options.map((opt, i) => (
          <label
            key={i}
            style={{
              display: "block",
              marginBottom: "0.5rem",
              cursor: answered ? "default" : "pointer",
            }}
          >
            <input
              type="radio"
              name={`question-${index}`}
              value={i}
              checked={selected === i}
              disabled={answered}
              onChange={() => choose(i)}
            />
            {" "}{opt}
          </label>
        ))}
      </fieldset>

      {answered && (
        <div style={{ marginTop: "1rem" }}>
          <p style={{ color: isCorrect ? "green" : "red", fontWeight: "bold" }}>
            {isCorrect ? "Correct!" : `Incorrect — the correct answer is "${q.options[q.correct_index]}".`}
          </p>
          <p>{q.explanation}</p>
          <button onClick={next}>Next</button>
        </div>
      )}
    </div>
  );
}
