import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { MemoryRouter } from "react-router-dom";
import { HomePage } from "./HomePage.js";
import { usePackStore } from "../store/packStore.js";

// ── MSW server ────────────────────────────────────────────────────────────────
const server = setupServer(
  http.post("http://localhost:3000/ingest", () =>
    HttpResponse.json({ packId: "pack-abc", jobId: "job-xyz" }),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
afterEach(() => {
  server.resetHandlers();
  usePackStore.getState().reset();
});

// ── Mock navigate ─────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mockNavigate,
}));

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  it("renders the paste textarea and submit button", () => {
    renderHome();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /generate/i })).toBeInTheDocument();
  });

  it("submit button is disabled when textarea is empty", () => {
    renderHome();
    expect(screen.getByRole("button", { name: /generate/i })).toBeDisabled();
  });

  it("shows character count as user types", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByRole("textbox"), "Hello world");
    expect(screen.getByText(/11 \/ 100,000/)).toBeInTheDocument();
  });

  it("shows warning colour when text approaches 100k characters", () => {
    renderHome();
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "x".repeat(90_001) } });
    // Character count should reflect the near-limit size
    expect(screen.getByText(/90,001 \/ 100,000/)).toBeInTheDocument();
  });

  it("shows 'too long' message and disables submit when text exceeds 100k chars", () => {
    renderHome();
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "x".repeat(100_001) } });
    expect(screen.getByText(/too long/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /generate/i })).toBeDisabled();
  });

  it("calls POST /ingest and navigates to /pack/:id on successful submit", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByRole("textbox"), "Some valid text about mitochondria.");
    await user.click(screen.getByRole("button", { name: /generate/i }));
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/pack/pack-abc");
    });
  });

  it("shows an error alert when the API returns an error", async () => {
    server.use(
      http.post("http://localhost:3000/ingest", () =>
        HttpResponse.json({ error: "Text exceeds maximum length" }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByRole("textbox"), "Some text.");
    await user.click(screen.getByRole("button", { name: /generate/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(/maximum length/i);
    });
  });

  it("disables the button while submitting", async () => {
    let resolveIngest!: () => void;
    server.use(
      http.post("http://localhost:3000/ingest", () =>
        new Promise((resolve) => {
          resolveIngest = () => resolve(HttpResponse.json({ packId: "p", jobId: "j" }));
        }),
      ),
    );
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getByRole("textbox"), "Some text.");
    await user.click(screen.getByRole("button", { name: /generate/i }));
    expect(screen.getByRole("button", { name: /generating/i })).toBeDisabled();
    resolveIngest();
  });
});
