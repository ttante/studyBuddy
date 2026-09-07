import { useState } from "react";
import type { SectionStatus } from "../api/client.js";

interface Props {
  status: SectionStatus;
  content: { formatted: string } | null;
  rawText: string | null;
}

export function TranscriptTab({ status, content, rawText }: Props) {
  const [showRaw, setShowRaw] = useState(false);

  if (status === "pending") {
    return <p aria-live="polite">Generating transcript…</p>;
  }

  if (status === "error") {
    return <p role="alert">Transcript generation failed.</p>;
  }

  return (
    <div>
      <div style={{ marginBottom: "0.75rem" }}>
        <button
          aria-pressed={!showRaw}
          onClick={() => setShowRaw(false)}
          style={{ marginRight: "0.5rem" }}
        >
          Formatted
        </button>
        <button
          aria-pressed={showRaw}
          onClick={() => setShowRaw(true)}
        >
          Raw
        </button>
      </div>

      {showRaw ? (
        <pre style={{ whiteSpace: "pre-wrap", fontFamily: "monospace" }}>
          {rawText ?? ""}
        </pre>
      ) : (
        <div
          dangerouslySetInnerHTML={{ __html: content?.formatted ?? "" }}
          style={{ lineHeight: 1.6 }}
        />
      )}
    </div>
  );
}
