import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GlossaryTab } from "./GlossaryTab.js";

const content = {
  terms: [
    { term: "Mitosis", definition: "Cell division producing two identical daughter cells." },
    { term: "Chromosome", definition: "A thread-like structure of DNA and protein." },
    { term: "Allele", definition: "A variant form of a gene." },
  ],
};

describe("GlossaryTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<GlossaryTab status="pending" content={null} />);
    expect(screen.getByText(/generating glossary/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<GlossaryTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<GlossaryTab status="done" content={null} />);
    expect(screen.getByText(/generating glossary/i)).toBeInTheDocument();
  });

  it("renders all terms and definitions", () => {
    render(<GlossaryTab status="done" content={content} />);
    expect(screen.getByText("Mitosis")).toBeInTheDocument();
    expect(screen.getByText("Cell division producing two identical daughter cells.")).toBeInTheDocument();
    expect(screen.getByText("Chromosome")).toBeInTheDocument();
    expect(screen.getByText("Allele")).toBeInTheDocument();
  });

  it("sorts terms A–Z by default", () => {
    render(<GlossaryTab status="done" content={content} />);
    const terms = screen.getAllByRole("term");
    expect(terms[0]).toHaveTextContent("Allele");
    expect(terms[1]).toHaveTextContent("Chromosome");
    expect(terms[2]).toHaveTextContent("Mitosis");
  });

  it("toggles to original order when sort button is clicked", async () => {
    const user = userEvent.setup();
    render(<GlossaryTab status="done" content={content} />);
    await user.click(screen.getByRole("button"));
    const terms = screen.getAllByRole("term");
    expect(terms[0]).toHaveTextContent("Mitosis");
    expect(terms[1]).toHaveTextContent("Chromosome");
    expect(terms[2]).toHaveTextContent("Allele");
  });

  it("toggles back to A–Z when clicked again", async () => {
    const user = userEvent.setup();
    render(<GlossaryTab status="done" content={content} />);
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByRole("button"));
    const terms = screen.getAllByRole("term");
    expect(terms[0]).toHaveTextContent("Allele");
  });

  it("sort button has aria-pressed reflecting sort state", async () => {
    const user = userEvent.setup();
    render(<GlossaryTab status="done" content={content} />);
    const btn = screen.getByRole("button");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "false");
  });
});
