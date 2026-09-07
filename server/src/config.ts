import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(32).default("dev-secret-must-be-changed-in-production!!"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  const missing = result.error.issues
    .map((i) => `  ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  console.error(`[config] Invalid environment variables:\n${missing}`);
  process.exit(1);
}

export const config = result.data;
