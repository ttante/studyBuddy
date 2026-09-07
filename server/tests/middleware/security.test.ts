import { describe, it, expect, vi } from "vitest";
import request from "supertest";

vi.mock("../../src/db/index.js", () => ({ get db() { return undefined; } }));
vi.mock("../../src/queues.js",   () => ({ ingestQueue: { add: vi.fn() } }));

const { app } = await import("../../src/app.js");

describe("Helmet security headers", () => {
  it("sets X-Content-Type-Options: nosniff", async () => {
    const res = await request(app).get("/ping");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("sets X-Frame-Options", async () => {
    const res = await request(app).get("/ping");
    expect(res.headers["x-frame-options"]).toBeDefined();
  });

  it("sets a Content-Security-Policy header", async () => {
    const res = await request(app).get("/ping");
    expect(res.headers["content-security-policy"]).toBeDefined();
  });
});

describe("CORS", () => {
  it("allows requests from localhost:5173", async () => {
    const res = await request(app)
      .get("/ping")
      .set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("does not echo back arbitrary origins", async () => {
    const res = await request(app)
      .get("/ping")
      .set("Origin", "http://evil.example.com");
    expect(res.headers["access-control-allow-origin"]).not.toBe("http://evil.example.com");
  });

  it("responds to OPTIONS preflight with 204", async () => {
    const res = await request(app)
      .options("/ping")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET");
    expect(res.status).toBe(204);
  });

  it("allows credentials", async () => {
    const res = await request(app)
      .get("/ping")
      .set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });
});
