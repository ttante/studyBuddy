import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { McqTab } from "./McqTab.js";

const content = {
  questions: [
    {
      question: "What is the powerhouse of the cell?",
      options: ["Nucleus", "Mitochondria", "Ribosome", "Golgi apparatus"],
      correct_index: 1,
      explanation: "The mitochondria produces ATP via cellular respiration.",
    },
    {
      question: "What carries oxygen in the blood?",
      options: ["White blood cells", "Plasma", "Hemoglobin", "Platelets"],
      correct_index: 2,
      explanation: "Hemoglobin is an iron-containing protein in red blood cells.",
    },
  ],
};

describe("McqTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<McqTab status="pending" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<McqTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<McqTab status="done" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("renders the first question", () => {
    render(<McqTab status="done" content={content} />);
    expect(screen.getByText("What is the powerhouse of the cell?")).toBeInTheDocument();
  });

  it("renders all options as radio buttons", () => {
    render(<McqTab status="done" content={content} />);
    expect(screen.getAllByRole("radio")).toHaveLength(4);
  });

  it("does not show the explanation before answering", () => {
    render(<McqTab status="done" content={content} />);
    expect(screen.queryByText(/mitochondria produces ATP/i)).not.toBeInTheDocument();
  });

  it("locks the answer and shows explanation after selecting an option", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    await user.click(screen.getByLabelText("Mitochondria"));
    expect(screen.getByText(/mitochondria produces ATP/i)).toBeInTheDocument();
    expect(screen.getAllByRole("radio")[0]).toBeDisabled();
  });

  it("marks the selected option as correct when the right answer is chosen", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    const correctOption = screen.getByLabelText("Mitochondria");
    await user.click(correctOption);
    expect(screen.getByText(/correct/i)).toBeInTheDocument();
  });

  it("marks the selected option as incorrect when the wrong answer is chosen", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    await user.click(screen.getByLabelText("Nucleus"));
    expect(screen.getByText(/incorrect/i)).toBeInTheDocument();
  });

  it("shows a Next button after answering", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    await user.click(screen.getByLabelText("Mitochondria"));
    expect(screen.getByRole("button", { name: /next/i })).toBeInTheDocument();
  });

  it("advances to the next question when Next is clicked", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    await user.click(screen.getByLabelText("Mitochondria"));
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("What carries oxygen in the blood?")).toBeInTheDocument();
  });

  it("shows the score summary after all questions are answered", async () => {
    const user = userEvent.setup();
    render(<McqTab status="done" content={content} />);
    await user.click(screen.getByLabelText("Mitochondria"));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await user.click(screen.getByLabelText("Hemoglobin"));
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByRole("heading", { name: /score/i })).toBeInTheDocument();
  });

  it("shows current question number", () => {
    render(<McqTab status="done" content={content} />);
    expect(screen.getByText(/question 1 of 2/i)).toBeInTheDocument();
  });
});
