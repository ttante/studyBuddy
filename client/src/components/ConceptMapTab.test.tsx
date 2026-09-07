import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConceptMapTab } from "./ConceptMapTab.js";

// React Flow relies on ResizeObserver and canvas APIs not available in jsdom.
// Stub the minimum surface so the component can mount without crashing.
vi.stubGlobal("ResizeObserver", class {
  observe()   {}
  unobserve() {}
  disconnect() {}
});

const content = {
  nodes: [
    { id: "1", label: "Cell", description: "The basic unit of life." },
    { id: "2", label: "Mitochondria", description: "Produces ATP." },
    { id: "3", label: "Nucleus", description: "Contains DNA." },
  ],
  edges: [
    { source: "1", target: "2", label: "contains" },
    { source: "1", target: "3", label: "contains" },
  ],
};

describe("ConceptMapTab", () => {
  it("shows a loading message when status is pending", () => {
    render(<ConceptMapTab status="pending" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("shows an error message when status is error", () => {
    render(<ConceptMapTab status="error" content={null} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("shows loading when done but content is null", () => {
    render(<ConceptMapTab status="done" content={null} />);
    expect(screen.getByText(/generating/i)).toBeInTheDocument();
  });

  it("renders a container with sufficient height for the graph", () => {
    const { container } = render(<ConceptMapTab status="done" content={content} />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).not.toBeNull();
    const height = parseInt(wrapper.style.height ?? "0", 10);
    expect(height).toBeGreaterThanOrEqual(400);
  });

  it("renders one node element per content node", () => {
    render(<ConceptMapTab status="done" content={content} />);
    // React Flow renders node labels as text content inside the flow
    expect(screen.getByText("Cell")).toBeInTheDocument();
    expect(screen.getByText("Mitochondria")).toBeInTheDocument();
    expect(screen.getByText("Nucleus")).toBeInTheDocument();
  });

  it("shows node descriptions as tooltips via title attributes", () => {
    render(<ConceptMapTab status="done" content={content} />);
    expect(screen.getByTitle("The basic unit of life.")).toBeInTheDocument();
  });

  it("renders without crashing when edges are present", () => {
    const { container } = render(<ConceptMapTab status="done" content={content} />);
    expect(container.firstElementChild).not.toBeNull();
  });
});
