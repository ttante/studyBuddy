import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { ingest, getPack, ApiError } from "./client.js";

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

const BASE = "http://localhost:3000";

describe("ingest()", () => {
  it("posts to /ingest and returns packId + jobId", async () => {
    server.use(
      http.post(`${BASE}/ingest`, () =>
        HttpResponse.json({ packId: "pack-1", jobId: "job-1" }),
      ),
    );
    const res = await ingest({ text: "hello", userId: "user-1" });
    expect(res).toEqual({ packId: "pack-1", jobId: "job-1" });
  });

  it("throws ApiError on 400", async () => {
    server.use(
      http.post(`${BASE}/ingest`, () =>
        HttpResponse.json({ error: "Text exceeds maximum length" }, { status: 400 }),
      ),
    );
    await expect(ingest({ text: "x".repeat(100_001), userId: "u" })).rejects.toThrow(
      ApiError,
    );
  });
});

describe("getPack()", () => {
  it("fetches pack by id", async () => {
    const pack = { id: "p1", title: "Bio", sourceType: "text", status: "done", createdAt: "2024-01-01" };
    server.use(http.get(`${BASE}/packs/p1`, () => HttpResponse.json(pack)));
    const res = await getPack("p1");
    expect(res.id).toBe("p1");
    expect(res.status).toBe("done");
  });

  it("throws ApiError on 404", async () => {
    server.use(
      http.get(`${BASE}/packs/missing`, () =>
        HttpResponse.json({ error: "Pack not found" }, { status: 404 }),
      ),
    );
    await expect(getPack("missing")).rejects.toThrow(ApiError);
  });
});
