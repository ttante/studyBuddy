import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SaqTab } from "./SaqTab.js";

const content = {
  questions: [
    {
      question: "Explain the role of ATP in cellular processes.",
      sample_answer: "ATP is the primary energy currency of the cell, providing energy for reactions including protein synthesis, active transport, and muscle contraction.",
    },
    {
      question: "What distinguishes mitosis from meiosis?",
      sample_answer: "Mitosis produces two genetically identical daughter cells for growth and repair, while meiosis produces four genetically distinct haploid cells for sexual reproduction.",
    },
  ],
};

describe("SaqTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<SaqTab status="pending" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<SaqTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<SaqTab status="done" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("renders all questions with numbering", () => {
    render(<SaqTab status="done" content={content} />);
    expect(screen.getByText("1.")).toBeInTheDocument();
    expect(screen.getByText("2.")).toBeInTheDocument();
    expect(screen.getByText("Explain the role of ATP in cellular processes.")).toBeInTheDocument();
    expect(screen.getByText("What distinguishes mitosis from meiosis?")).toBeInTheDocument();
  });

  it("hides all sample answers initially", () => {
    render(<SaqTab status="done" content={content} />);
    expect(screen.queryByText(/primary energy currency/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/genetically identical/i)).not.toBeInTheDocument();
  });

  it("shows a 'Show answer' button for each question", () => {
    render(<SaqTab status="done" content={content} />);
    expect(screen.getAllByRole("button", { name: /show answer/i })).toHaveLength(2);
  });

  it("reveals the sample answer when Show answer is clicked", async () => {
    const user = userEvent.setup();
    render(<SaqTab status="done" content={content} />);
    const buttons = screen.getAllByRole("button", { name: /show answer/i });
    await user.click(buttons[0]);
    expect(screen.getByText(/primary energy currency/i)).toBeInTheDocument();
  });

  it("does not reveal other answers when one is shown", async () => {
    const user = userEvent.setup();
    render(<SaqTab status="done" content={content} />);
    await user.click(screen.getAllByRole("button", { name: /show answer/i })[0]);
    expect(screen.queryByText(/genetically identical/i)).not.toBeInTheDocument();
  });

  it("changes button label to 'Hide answer' after revealing", async () => {
    const user = userEvent.setup();
    render(<SaqTab status="done" content={content} />);
    const btn = screen.getAllByRole("button", { name: /show answer/i })[0];
    await user.click(btn);
    expect(screen.getAllByRole("button", { name: /hide answer/i })).toHaveLength(1);
  });

  it("hides the answer again when Hide answer is clicked", async () => {
    const user = userEvent.setup();
    render(<SaqTab status="done" content={content} />);
    const btn = screen.getAllByRole("button", { name: /show answer/i })[0];
    await user.click(btn);
    await user.click(screen.getByRole("button", { name: /hide answer/i }));
    expect(screen.queryByText(/primary energy currency/i)).not.toBeInTheDocument();
  });
});
