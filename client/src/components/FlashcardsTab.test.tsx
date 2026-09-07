import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FlashcardsTab } from "./FlashcardsTab.js";

const content = {
  cards: [
    { front: "What is mitosis?", back: "Cell division producing two identical daughter cells." },
    { front: "What is meiosis?", back: "Cell division producing four genetically distinct cells." },
    { front: "What is DNA?", back: "Deoxyribonucleic acid, the hereditary material." },
  ],
};

describe("FlashcardsTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<FlashcardsTab status="pending" content={null} />);
    expect(screen.getByText(/generating flashcards/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<FlashcardsTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<FlashcardsTab status="done" content={null} />);
    expect(screen.getByText(/generating flashcards/i)).toBeInTheDocument();
  });

  it("shows loading when done but cards array is empty", () => {
    render(<FlashcardsTab status="done" content={{ cards: [] }} />);
    expect(screen.getByText(/generating flashcards/i)).toBeInTheDocument();
  });

  it("shows the front of the first card initially", () => {
    render(<FlashcardsTab status="done" content={content} />);
    expect(screen.getByText("What is mitosis?")).toBeInTheDocument();
  });

  it("shows card count", () => {
    render(<FlashcardsTab status="done" content={content} />);
    expect(screen.getByText("Card 1 of 3")).toBeInTheDocument();
  });

  it("flips to back when card is clicked", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /show answer/i }));
    expect(screen.getByText("Cell division producing two identical daughter cells.")).toBeInTheDocument();
  });

  it("flips back to front when clicked again", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /show answer/i }));
    await user.click(screen.getByRole("button", { name: /show question/i }));
    expect(screen.getByText("What is mitosis?")).toBeInTheDocument();
  });

  it("Previous button is disabled on the first card", () => {
    render(<FlashcardsTab status="done" content={content} />);
    expect(screen.getByRole("button", { name: /previous card/i })).toBeDisabled();
  });

  it("Next button is disabled on the last card", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /next card/i }));
    await user.click(screen.getByRole("button", { name: /next card/i }));
    expect(screen.getByRole("button", { name: /next card/i })).toBeDisabled();
  });

  it("advances to the next card when Next is clicked", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /next card/i }));
    expect(screen.getByText("Card 2 of 3")).toBeInTheDocument();
    expect(screen.getByText("What is meiosis?")).toBeInTheDocument();
  });

  it("goes back to the previous card when Previous is clicked", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /next card/i }));
    await user.click(screen.getByRole("button", { name: /previous card/i }));
    expect(screen.getByText("Card 1 of 3")).toBeInTheDocument();
    expect(screen.getByText("What is mitosis?")).toBeInTheDocument();
  });

  it("resets flip state when navigating to a new card", async () => {
    const user = userEvent.setup();
    render(<FlashcardsTab status="done" content={content} />);
    await user.click(screen.getByRole("button", { name: /show answer/i }));
    await user.click(screen.getByRole("button", { name: /next card/i }));
    expect(screen.getByText("What is meiosis?")).toBeInTheDocument();
  });
});
