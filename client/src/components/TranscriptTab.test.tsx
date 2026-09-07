import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TranscriptTab } from "./TranscriptTab.js";

describe("TranscriptTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<TranscriptTab status="pending" content={null} rawText={null} />);
    expect(screen.getByText(/generating transcript/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<TranscriptTab status="error" content={null} rawText={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/failed/i)).toBeInTheDocument();
  });

  it("renders formatted content by default when done", () => {
    render(
      <TranscriptTab
        status="done"
        content={{ formatted: "<p>Hello world</p>" }}
        rawText="Hello world"
      />,
    );
    expect(screen.getByText("Hello world")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /formatted/i })).toBeInTheDocument();
  });

  it("shows Formatted and Raw toggle buttons", () => {
    render(
      <TranscriptTab status="done" content={{ formatted: "<p>text</p>" }} rawText="text" />,
    );
    expect(screen.getByRole("button", { name: /formatted/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /raw/i })).toBeInTheDocument();
  });

  it("switches to raw text when Raw button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <TranscriptTab
        status="done"
        content={{ formatted: "<p>formatted</p>" }}
        rawText="raw source text"
      />,
    );
    await user.click(screen.getByRole("button", { name: /raw/i }));
    expect(screen.getByText("raw source text")).toBeInTheDocument();
  });

  it("switches back to formatted when Formatted button is clicked", async () => {
    const user = userEvent.setup();
    render(
      <TranscriptTab
        status="done"
        content={{ formatted: "<p>formatted view</p>" }}
        rawText="raw source text"
      />,
    );
    await user.click(screen.getByRole("button", { name: /raw/i }));
    await user.click(screen.getByRole("button", { name: /formatted/i }));
    expect(screen.getByText("formatted view")).toBeInTheDocument();
  });

  it("raw button has aria-pressed=true when in raw mode", async () => {
    const user = userEvent.setup();
    render(
      <TranscriptTab status="done" content={{ formatted: "<p>x</p>" }} rawText="x" />,
    );
    const rawBtn = screen.getByRole("button", { name: /raw/i });
    expect(rawBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(rawBtn);
    expect(rawBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("shows empty string for raw when rawText is null", async () => {
    const user = userEvent.setup();
    render(
      <TranscriptTab status="done" content={{ formatted: "<p>x</p>" }} rawText={null} />,
    );
    await user.click(screen.getByRole("button", { name: /raw/i }));
    const pre = document.querySelector("pre");
    expect(pre?.textContent).toBe("");
  });
});
