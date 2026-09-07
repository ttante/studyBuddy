import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MisconceptionsTab } from "./MisconceptionsTab.js";

const content = {
  items: [
    {
      misconception: "Evolution means organisms trying to improve themselves.",
      correction: "Evolution is driven by random mutation and natural selection — there is no intentionality or goal.",
    },
    {
      misconception: "We only use 10% of our brains.",
      correction: "Brain imaging shows activity across virtually all brain regions; the 10% figure has no scientific basis.",
    },
  ],
};

describe("MisconceptionsTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<MisconceptionsTab status="pending" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<MisconceptionsTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<MisconceptionsTab status="done" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("renders all misconception statements", () => {
    render(<MisconceptionsTab status="done" content={content} />);
    expect(screen.getByText(/Evolution means organisms trying/i)).toBeInTheDocument();
    expect(screen.getByText(/We only use 10%/i)).toBeInTheDocument();
  });

  it("hides corrections by default", () => {
    render(<MisconceptionsTab status="done" content={content} />);
    expect(screen.queryByText(/random mutation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Brain imaging/i)).not.toBeInTheDocument();
  });

  it("shows a toggle button for each item", () => {
    render(<MisconceptionsTab status="done" content={content} />);
    expect(screen.getAllByRole("button", { name: /why.*wrong|show correction/i })).toHaveLength(2);
  });

  it("reveals the correction when the toggle is clicked", async () => {
    const user = userEvent.setup();
    render(<MisconceptionsTab status="done" content={content} />);
    await user.click(screen.getAllByRole("button")[0]);
    expect(screen.getByText(/random mutation/i)).toBeInTheDocument();
  });

  it("does not reveal other corrections when one is opened", async () => {
    const user = userEvent.setup();
    render(<MisconceptionsTab status="done" content={content} />);
    await user.click(screen.getAllByRole("button")[0]);
    expect(screen.queryByText(/Brain imaging/i)).not.toBeInTheDocument();
  });

  it("hides the correction again when toggled a second time", async () => {
    const user = userEvent.setup();
    render(<MisconceptionsTab status="done" content={content} />);
    const btn = screen.getAllByRole("button")[0];
    await user.click(btn);
    await user.click(btn);
    expect(screen.queryByText(/random mutation/i)).not.toBeInTheDocument();
  });

  it("changes button label after expanding", async () => {
    const user = userEvent.setup();
    render(<MisconceptionsTab status="done" content={content} />);
    const btn = screen.getAllByRole("button")[0];
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });
});
