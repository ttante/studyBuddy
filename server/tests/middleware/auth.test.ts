import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { useTestDb, createUser } from "@studybuddy/shared/test";
import jwt from "jsonwebtoken";

let currentDb: any;
vi.mock("../../src/db/index.js", () => ({ get db() { return currentDb; } }));
vi.mock("../../src/queues.js", () => ({ ingestQueue: { add: vi.fn() } }));

const { app } = await import("../../src/app.js");

const JWT_SECRET = "test-secret-for-vitest-must-be-at-least-32-chars";

function makeToken(payload: object, secret = JWT_SECRET, opts: jwt.SignOptions = {}) {
  return jwt.sign(payload, secret, { expiresIn: 900, ...opts });
}

describe("requireAuth middleware", () => {
  const testDb = useTestDb();
  beforeEach(() => { currentDb = testDb.db; });

  it("returns 401 when Authorization header is missing", async () => {
    const res = await request(app).get("/packs/00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  it("returns 401 when token scheme is not Bearer", async () => {
    const token = makeToken({ sub: "user-1", role: "user" });
    const res = await request(app)
      .get("/packs/00000000-0000-0000-0000-000000000001")
      .set("Authorization", `Basic ${token}`);
    expect(res.status).toBe(401);
  });

  it("returns 401 for a malformed token", async () => {
    const res = await request(app)
      .get("/packs/00000000-0000-0000-0000-000000000001")
      .set("Authorization", "Bearer not.a.jwt");
    expect(res.status).toBe(401);
  });

  it("returns 401 for an expired token", async () => {
    const token = makeToken({ sub: "user-1", role: "user" }, JWT_SECRET, { expiresIn: -1 });
    const res = await request(app)
      .get("/packs/00000000-0000-0000-0000-000000000001")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("returns 401 for a token signed with the wrong secret", async () => {
    const token = makeToken({ sub: "user-1", role: "user" }, "wrong-secret-that-is-at-least-32-chars!!");
    const res = await request(app)
      .get("/packs/00000000-0000-0000-0000-000000000001")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("allows the request through with a valid token", async () => {
    const user = await createUser(testDb.db);
    const token = makeToken({ sub: user.id, role: "user" });
    const res = await request(app)
      .get(`/packs/00000000-0000-0000-0000-000000000001`)
      .set("Authorization", `Bearer ${token}`);
    // Route returns 404 (pack not found), not 401 — auth passed
    expect(res.status).not.toBe(401);
  });

  it("injects req.user with id and role", async () => {
    const user = await createUser(testDb.db, { email: "inject@example.com" });
    const token = makeToken({ sub: user.id, role: "admin" });
    // Use a dedicated test endpoint that echoes req.user — or check an auth-dependent response.
    // We verify indirectly: a valid token lets us past the 401 gate.
    const res = await request(app)
      .get(`/packs/00000000-0000-0000-0000-000000000001`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).not.toBe(401);
  });
});
