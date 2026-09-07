import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PackViewPage } from "./PackViewPage.js";
import { usePackStore } from "../store/packStore.js";

// ── Stub useJobStream so tests control section events manually ────────────────
vi.mock("../hooks/useJobStream.js", () => ({ useJobStream: vi.fn() }));

const PACK_ID = "pack-xyz";
const pack = { id: PACK_ID, title: "Biology 101", sourceType: "text", status: "pending", createdAt: "" };

function renderPackView() {
  return render(
    <MemoryRouter initialEntries={[`/pack/${PACK_ID}`]}>
      <Routes>
        <Route path="/pack/:packId" element={<PackViewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  usePackStore.getState().reset();
  usePackStore.getState().setPack(pack, "job-1");
});

describe("PackViewPage", () => {
  it("renders the pack title", () => {
    renderPackView();
    expect(screen.getByRole("heading", { name: "Biology 101" })).toBeInTheDocument();
  });

  it("shows a tab for each of the 8 output sections", () => {
    renderPackView();
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(8);
  });

  it("shows '…' suffix on tabs that are still pending", () => {
    renderPackView();
    expect(screen.getByRole("tab", { name: /Flashcards/i })).toHaveTextContent("…");
  });

  it("removes '…' suffix when a section completes", () => {
    renderPackView();
    act(() => {
      usePackStore.getState().updateSection("flashcards", "done");
    });
    expect(screen.getByRole("tab", { name: /Flashcards/i })).not.toHaveTextContent("…");
  });

  it("shows '✗' suffix on a section that errored", () => {
    renderPackView();
    act(() => {
      usePackStore.getState().updateSection("summary", "error");
    });
    expect(screen.getByRole("tab", { name: /Summary/i })).toHaveTextContent("✗");
  });

  it("renders a progress bar with correct aria attributes", () => {
    renderPackView();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "8");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
  });

  it("updates progress bar aria-valuenow as sections complete", () => {
    renderPackView();
    act(() => {
      usePackStore.getState().updateSection("flashcards", "done");
      usePackStore.getState().updateSection("summary", "done");
    });
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
  });

  it("shows '0 of 8 sections complete' initially", () => {
    renderPackView();
    expect(screen.getByText("0 of 8 sections complete")).toBeInTheDocument();
  });

  it("updates section count as sections arrive", () => {
    renderPackView();
    act(() => {
      usePackStore.getState().updateSection("glossary", "done");
    });
    expect(screen.getByText("1 of 8 sections complete")).toBeInTheDocument();
  });
});
