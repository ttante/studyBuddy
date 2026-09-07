import { test, expect } from "@playwright/test";

/**
 * Golden path: paste text → submit → all 8 section tabs render content.
 *
 * NOTE: These tests are stubs pending TICKET-016 (React scaffold) and
 * TICKET-017–018 (ingest form + SSE progress). Selectors and assertions
 * will be filled in as those tickets land. The infrastructure (Playwright
 * config, webServer, docker-compose.test.yml) is ready now.
 */

const SAMPLE_TEXT = `
  The mitochondria is the powerhouse of the cell. It produces ATP through a
  process called oxidative phosphorylation. The electron transport chain drives
  protons across the inner mitochondrial membrane, creating a gradient that ATP
  synthase uses to produce ATP. This process is highly efficient and central to
  aerobic respiration in all eukaryotic cells.
`.repeat(10);

test.describe("golden path — text ingest", () => {
  test.skip(
    !process.env.APP_READY,
    "Skipped until client is built (TICKET-016). Set APP_READY=1 to run.",
  );

  test("submits text and sees all 8 sections complete", async ({ page }) => {
    await page.goto("/");

    // Fill in the text input and submit
    await page.getByRole("textbox", { name: /paste/i }).fill(SAMPLE_TEXT);
    await page.getByRole("button", { name: /generate|create/i }).click();

    // All 8 section tabs should eventually show content
    const sections = [
      "Summary", "Glossary", "Flashcards", "Multiple Choice",
      "Short Answer", "Misconceptions", "Concept Map", "Transcript",
    ];

    for (const section of sections) {
      await expect(
        page.getByRole("tab", { name: section }),
        `${section} tab should not show a spinner`,
      ).not.toContainText("…", { timeout: 120_000 });
    }
  });
});

test.describe("error path — oversized input", () => {
  test.skip(
    !process.env.APP_READY,
    "Skipped until client is built (TICKET-016). Set APP_READY=1 to run.",
  );

  test("shows error when text exceeds 100k characters", async ({ page }) => {
    await page.goto("/");

    const oversized = "x".repeat(100_001);
    await page.getByRole("textbox", { name: /paste/i }).fill(oversized);
    await page.getByRole("button", { name: /generate|create/i }).click();

    await expect(page.getByRole("alert")).toContainText(/too long|100,000/i);
  });
});
