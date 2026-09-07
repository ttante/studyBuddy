import { useState } from "react";
import { useParams } from "react-router-dom";
import { usePackStore, OUTPUT_TYPES, type OutputType } from "../store/packStore.js";
import { useJobStream } from "../hooks/useJobStream.js";
import { TranscriptTab } from "../components/TranscriptTab.js";
import { SummaryTab } from "../components/SummaryTab.js";
import { GlossaryTab } from "../components/GlossaryTab.js";
import { FlashcardsTab } from "../components/FlashcardsTab.js";
import { McqTab } from "../components/McqTab.js";
import { SaqTab } from "../components/SaqTab.js";
import { MisconceptionsTab } from "../components/MisconceptionsTab.js";
import { ConceptMapTab } from "../components/ConceptMapTab.js";

const SECTION_LABELS: Record<OutputType, string> = {
  formatted_transcript: "Transcript",
  summary:              "Summary",
  glossary:             "Glossary",
  flashcards:           "Flashcards",
  mcq:                  "Multiple Choice",
  saq:                  "Short Answer",
  misconceptions:       "Misconceptions",
  concept_map:          "Concept Map",
};

export function PackViewPage() {
  const { packId } = useParams<{ packId: string }>();
  const { pack, sections, inputText } = usePackStore();
  const [activeTab, setActiveTab] = useState<OutputType>("formatted_transcript");

  useJobStream(packId);

  const doneCount = OUTPUT_TYPES.filter((t) => sections[t]?.status !== "pending").length;
  const progress  = Math.round((doneCount / OUTPUT_TYPES.length) * 100);

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1>{pack?.title ?? "Study Pack"}</h1>

      <div
        role="progressbar"
        aria-valuenow={doneCount}
        aria-valuemin={0}
        aria-valuemax={OUTPUT_TYPES.length}
        aria-label="Generation progress"
        style={{ marginBottom: "1.5rem" }}
      >
        <div style={{ background: "#eee", borderRadius: 4, height: 8 }}>
          <div
            style={{
              background: "#4caf50",
              width: `${progress}%`,
              height: "100%",
              borderRadius: 4,
              transition: "width 0.3s ease",
            }}
          />
        </div>
        <small>{doneCount} of {OUTPUT_TYPES.length} sections complete</small>
      </div>

      <div role="tablist" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        {OUTPUT_TYPES.map((type) => {
          const status = sections[type]?.status ?? "pending";
          const label  = SECTION_LABELS[type];
          const isActive = type === activeTab;
          return (
            <button
              key={type}
              role="tab"
              aria-selected={isActive}
              aria-label={label}
              onClick={() => setActiveTab(type)}
              style={{ padding: "0.4rem 0.8rem", opacity: status === "pending" ? 0.5 : 1, fontWeight: isActive ? "bold" : "normal" }}
            >
              {label}{status === "pending" ? " …" : status === "error" ? " ✗" : ""}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" style={{ marginTop: "1.5rem" }}>
        {activeTab === "formatted_transcript" && (
          <TranscriptTab
            status={sections["formatted_transcript"]?.status ?? "pending"}
            content={sections["formatted_transcript"]?.content as { formatted: string } | null}
            rawText={inputText}
          />
        )}
        {activeTab === "summary" && (
          <SummaryTab
            status={sections["summary"]?.status ?? "pending"}
            content={sections["summary"]?.content as any}
          />
        )}
        {activeTab === "glossary" && (
          <GlossaryTab
            status={sections["glossary"]?.status ?? "pending"}
            content={sections["glossary"]?.content as any}
          />
        )}
        {activeTab === "flashcards" && (
          <FlashcardsTab
            status={sections["flashcards"]?.status ?? "pending"}
            content={sections["flashcards"]?.content as any}
          />
        )}
        {activeTab === "mcq" && (
          <McqTab
            status={sections["mcq"]?.status ?? "pending"}
            content={sections["mcq"]?.content as any}
          />
        )}
        {activeTab === "saq" && (
          <SaqTab
            status={sections["saq"]?.status ?? "pending"}
            content={sections["saq"]?.content as any}
          />
        )}
        {activeTab === "misconceptions" && (
          <MisconceptionsTab
            status={sections["misconceptions"]?.status ?? "pending"}
            content={sections["misconceptions"]?.content as any}
          />
        )}
        {activeTab === "concept_map" && (
          <ConceptMapTab
            status={sections["concept_map"]?.status ?? "pending"}
            content={sections["concept_map"]?.content as any}
          />
        )}
      </div>
    </main>
  );
}
