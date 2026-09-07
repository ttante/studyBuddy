import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePackStore } from "../store/packStore.js";
import { useJobStream } from "./useJobStream.js";

// ── Mock EventSource ──────────────────────────────────────────────────────────

interface MockEventSourceInstance {
  listeners: Record<string, ((e: MessageEvent) => void)[]>;
  close: ReturnType<typeof vi.fn>;
  emit: (event: string, data: unknown) => void;
}

let lastInstance: MockEventSourceInstance | null = null;

class MockEventSource {
  readonly listeners: Record<string, ((e: MessageEvent) => void)[]> = {};
  close = vi.fn();

  constructor(_url: string) {
    lastInstance = this as unknown as MockEventSourceInstance;
    (lastInstance as MockEventSourceInstance).emit = (event, data) => {
      const msg = new MessageEvent(event, { data: JSON.stringify(data) });
      (this.listeners[event] ?? []).forEach((fn) => fn(msg));
    };
  }

  addEventListener(event: string, fn: (e: MessageEvent) => void) {
    (this.listeners[event] ??= []).push(fn);
  }
}

vi.stubGlobal("EventSource", MockEventSource);

// ── Tests ─────────────────────────────────────────────────────────────────────

const PACK_ID = "pack-test-1";

beforeEach(() => {
  lastInstance = null;
  usePackStore.getState().reset();
  usePackStore.getState().setPack(
    { id: PACK_ID, title: "Test", sourceType: "text", status: "pending", createdAt: "" },
    "job-1",
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useJobStream", () => {
  it("opens an EventSource for the given packId", () => {
    renderHook(() => useJobStream(PACK_ID));
    expect(lastInstance).not.toBeNull();
  });

  it("updates section status when a 'section' event arrives", () => {
    renderHook(() => useJobStream(PACK_ID));
    act(() => {
      lastInstance!.emit("section", { type: "flashcards", status: "done", progress: 1 });
    });
    expect(usePackStore.getState().sections["flashcards"].status).toBe("done");
  });

  it("closes the EventSource when the component unmounts", () => {
    const { unmount } = renderHook(() => useJobStream(PACK_ID));
    unmount();
    expect(lastInstance!.close).toHaveBeenCalled();
  });

  it("handles multiple section events in sequence", () => {
    renderHook(() => useJobStream(PACK_ID));
    act(() => {
      lastInstance!.emit("section", { type: "summary", status: "done", progress: 1 });
      lastInstance!.emit("section", { type: "glossary", status: "done", progress: 2 });
      lastInstance!.emit("section", { type: "flashcards", status: "error", progress: 3 });
    });
    const { sections } = usePackStore.getState();
    expect(sections["summary"].status).toBe("done");
    expect(sections["glossary"].status).toBe("done");
    expect(sections["flashcards"].status).toBe("error");
  });

  it("does not open a stream when packId is undefined", () => {
    renderHook(() => useJobStream(undefined));
    expect(lastInstance).toBeNull();
  });
});
