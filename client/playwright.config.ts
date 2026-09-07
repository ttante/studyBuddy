import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir:    "./e2e",
  timeout:    30_000,
  retries:    process.env.CI ? 2 : 0,
  workers:    1,
  fullyParallel: false,

  use: {
    baseURL:     process.env.APP_URL ?? "http://localhost:5173",
    trace:       "on-first-retry",
    screenshot:  "only-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],

  // Start the Vite dev server automatically when running e2e tests locally.
  // In CI, the app stack is started by docker-compose.test.yml before playwright runs.
  webServer: process.env.CI
    ? undefined
    : {
        command: "pnpm dev",
        url:     "http://localhost:5173",
        reuseExistingServer: true,
        timeout: 30_000,
      },
});
