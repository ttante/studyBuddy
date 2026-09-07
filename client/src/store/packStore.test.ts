import { describe, it, expect, beforeEach } from "vitest";
import { usePackStore, OUTPUT_TYPES } from "./packStore.js";

const pack = { id: "p1", title: "Test Pack", sourceType: "text", status: "pending", createdAt: "" };

beforeEach(() => usePackStore.getState().reset());

describe("packStore", () => {
  it("starts with all sections in 'pending' state", () => {
    const { sections } = usePackStore.getState();
    for (const type of OUTPUT_TYPES) {
      expect(sections[type].status).toBe("pending");
    }
  });

  it("setPack resets sections and stores pack + jobId", () => {
    usePackStore.getState().setPack(pack, "job-1");
    const state = usePackStore.getState();
    expect(state.pack?.id).toBe("p1");
    expect(state.jobId).toBe("job-1");
    expect(state.sections["flashcards"].status).toBe("pending");
  });

  it("updateSection changes only the target section", () => {
    usePackStore.getState().setPack(pack, "job-1");
    usePackStore.getState().updateSection("flashcards", "done");
    const { sections } = usePackStore.getState();
    expect(sections["flashcards"].status).toBe("done");
    expect(sections["summary"].status).toBe("pending");
  });

  it("setSubmitting toggles isSubmitting", () => {
    expect(usePackStore.getState().isSubmitting).toBe(false);
    usePackStore.getState().setSubmitting(true);
    expect(usePackStore.getState().isSubmitting).toBe(true);
  });

  it("reset clears pack, jobId, and sections", () => {
    usePackStore.getState().setPack(pack, "job-1");
    usePackStore.getState().updateSection("flashcards", "done");
    usePackStore.getState().reset();
    const state = usePackStore.getState();
    expect(state.pack).toBeNull();
    expect(state.jobId).toBeNull();
    expect(state.sections["flashcards"].status).toBe("pending");
  });
});
