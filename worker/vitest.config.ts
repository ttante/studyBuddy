import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    envFile: ".env.test",
    pool: "forks",
    env: {
      DATABASE_URL: "postgresql://studybuddy:localdev@localhost:5432/studybuddy_test",
      DATABASE_URL_TEST: "postgresql://studybuddy:localdev@localhost:5432/studybuddy_test",
      REDIS_URL: "redis://localhost:6379",
      AI_SERVICE_URL: "http://localhost:8000",
      LM_STUDIO_URL: "http://localhost:1234",
      NODE_ENV: "test",
    },
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts"],
    },
  },
});
