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
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-for-vitest-must-be-at-least-32-chars",
      AUTH_RATE_LIMIT_MAX: "1000",
    },
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/db/migrate.ts", "src/db/seed.ts"],
    },
  },
});
