import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SummaryTab } from "./SummaryTab.js";

const content = {
  overview: "This course covers cell biology fundamentals.",
  main_topics: ["Cell structure", "Mitosis", "DNA replication"],
  key_takeaways: ["Cells are the basic unit of life", "DNA encodes proteins"],
};

describe("SummaryTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<SummaryTab status="pending" content={null} />);
    expect(screen.getByText(/generating summary/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<SummaryTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/failed/i)).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<SummaryTab status="done" content={null} />);
    expect(screen.getByText(/generating summary/i)).toBeInTheDocument();
  });

  it("renders the overview text", () => {
    render(<SummaryTab status="done" content={content} />);
    expect(screen.getByText(content.overview)).toBeInTheDocument();
  });

  it("renders an Overview heading", () => {
    render(<SummaryTab status="done" content={content} />);
    expect(screen.getByRole("heading", { name: /overview/i })).toBeInTheDocument();
  });

  it("renders all main topics as list items", () => {
    render(<SummaryTab status="done" content={content} />);
    expect(screen.getByText("Cell structure")).toBeInTheDocument();
    expect(screen.getByText("Mitosis")).toBeInTheDocument();
    expect(screen.getByText("DNA replication")).toBeInTheDocument();
  });

  it("renders all key takeaways", () => {
    render(<SummaryTab status="done" content={content} />);
    expect(screen.getByText("Cells are the basic unit of life")).toBeInTheDocument();
    expect(screen.getByText("DNA encodes proteins")).toBeInTheDocument();
  });

  it("omits Main Topics section when array is empty", () => {
    render(<SummaryTab status="done" content={{ ...content, main_topics: [] }} />);
    expect(screen.queryByRole("heading", { name: /main topics/i })).not.toBeInTheDocument();
  });

  it("omits Key Takeaways section when array is empty", () => {
    render(<SummaryTab status="done" content={{ ...content, key_takeaways: [] }} />);
    expect(screen.queryByRole("heading", { name: /key takeaways/i })).not.toBeInTheDocument();
  });
});
