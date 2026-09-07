import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { makeAuthRateLimit } from "../../src/middleware/rateLimit.js";

// Build a minimal express app with a tight rate limiter (max 2) so we can
// trigger 429 quickly without any DB or auth dependencies.
function buildTestApp(max: number) {
  const app = express();
  app.set("trust proxy", 1);
  app.use("/auth", makeAuthRateLimit(max));
  app.post("/auth/login",    (_req, res) => res.status(401).json({ error: "Invalid credentials" }));
  app.post("/auth/register", (_req, res) => res.status(400).json({ error: "Invalid request" }));
  app.get("/ping",           (_req, res) => res.json({ ok: true }));
  return app;
}

describe("auth rate limiting", () => {
  it("allows requests under the limit", async () => {
    const app = buildTestApp(5);
    const res = await request(app)
      .post("/auth/login")
      .set("X-Forwarded-For", "10.1.0.1")
      .send({});
    expect(res.status).not.toBe(429);
  });

  it("returns 429 after exceeding the max attempts from the same IP", async () => {
    const app = buildTestApp(2);
    const ip = "10.1.0.2";
    await request(app).post("/auth/login").set("X-Forwarded-For", ip).send({});
    await request(app).post("/auth/login").set("X-Forwarded-For", ip).send({});
    const res = await request(app).post("/auth/login").set("X-Forwarded-For", ip).send({});
    expect(res.status).toBe(429);
  });

  it("includes RateLimit headers on responses", async () => {
    const app = buildTestApp(5);
    const res = await request(app)
      .post("/auth/register")
      .set("X-Forwarded-For", "10.1.0.3")
      .send({});
    expect(res.headers["ratelimit-limit"]).toBeDefined();
  });

  it("includes Retry-After header on 429", async () => {
    const app = buildTestApp(2);
    const ip = "10.1.0.4";
    await request(app).post("/auth/register").set("X-Forwarded-For", ip).send({});
    await request(app).post("/auth/register").set("X-Forwarded-For", ip).send({});
    const res = await request(app).post("/auth/register").set("X-Forwarded-For", ip).send({});
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
  });

  it("does not rate-limit unprotected routes", async () => {
    const app = buildTestApp(2);
    const ip = "10.1.0.5";
    for (let i = 0; i < 10; i++) {
      await request(app).get("/ping").set("X-Forwarded-For", ip);
    }
    const res = await request(app).get("/ping").set("X-Forwarded-For", ip);
    expect(res.status).not.toBe(429);
  });

  it("isolates limits per IP — a different IP is not affected", async () => {
    const app = buildTestApp(2);
    await request(app).post("/auth/login").set("X-Forwarded-For", "10.1.0.6").send({});
    await request(app).post("/auth/login").set("X-Forwarded-For", "10.1.0.6").send({});
    await request(app).post("/auth/login").set("X-Forwarded-For", "10.1.0.6").send({}); // 429 for this IP

    const res = await request(app).post("/auth/login").set("X-Forwarded-For", "10.1.0.7").send({});
    expect(res.status).not.toBe(429);
  });
});
