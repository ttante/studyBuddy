import { create } from "zustand";
import type { Pack, SectionStatus } from "../api/client.js";

export const OUTPUT_TYPES = [
  "formatted_transcript",
  "summary",
  "glossary",
  "flashcards",
  "mcq",
  "saq",
  "misconceptions",
  "concept_map",
] as const;

export type OutputType = (typeof OUTPUT_TYPES)[number];

export interface SectionState {
  status: SectionStatus;
  content: unknown | null;
}

interface PackState {
  pack: Pack | null;
  sections: Record<string, SectionState>;
  jobId: string | null;
  isSubmitting: boolean;
  inputText: string | null;

  setPack: (pack: Pack, jobId: string) => void;
  updateSection: (type: string, status: SectionStatus, content?: unknown) => void;
  setSubmitting: (v: boolean) => void;
  setInputText: (text: string) => void;
  reset: () => void;
}

const initialSections = (): Record<string, SectionState> =>
  Object.fromEntries(OUTPUT_TYPES.map((t) => [t, { status: "pending", content: null }]));

export const usePackStore = create<PackState>((set) => ({
  pack:        null,
  sections:    initialSections(),
  jobId:       null,
  isSubmitting: false,
  inputText:   null,

  setPack: (pack, jobId) =>
    set({ pack, jobId, sections: initialSections() }),

  updateSection: (type, status, content) =>
    set((state) => ({
      sections: {
        ...state.sections,
        [type]: { status, content: content !== undefined ? content : state.sections[type]?.content ?? null },
      },
    })),

  setSubmitting: (v) => set({ isSubmitting: v }),

  setInputText: (text) => set({ inputText: text }),

  reset: () => set({ pack: null, sections: initialSections(), jobId: null, isSubmitting: false, inputText: null }),
}));
