import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { useTestDb, createUser, createStudyPack } from "@studybuddy/shared/test";
import { schema } from "@studybuddy/shared";

const TEST_SECRET = "test-secret-for-vitest-must-be-at-least-32-chars";
function authHeader(userId = "00000000-0000-0000-0000-000000000001") {
  return jwt.sign({ sub: userId, role: "user" }, TEST_SECRET, { expiresIn: 900 });
}

// Proxy so the route's `db` import points at the per-test transaction db.
// Must use a getter — destructuring would capture the initial undefined value.
let currentDb: any;
vi.mock("../../src/db/index.js", () => ({
  get db() {
    return currentDb;
  },
}));

// Queue is not exercised by this route — stub it out.
vi.mock("../../src/queues.js", () => ({
  ingestQueue: { add: vi.fn() },
}));

// Import app AFTER the mocks are registered.
const { app } = await import("../../src/app.js");

describe("GET /packs/:id", () => {
  const testDb = useTestDb();

  beforeEach(() => {
    currentDb = testDb.db;
  });

  it("returns 404 when pack does not exist", async () => {
    const res = await request(app)
      .get("/packs/00000000-0000-0000-0000-000000000000")
      .set("Authorization", `Bearer ${authHeader()}`)
      .expect(404);

    expect(res.body).toMatchObject({ error: expect.stringMatching(/not found/i) });
  });

  it("returns pack fields with status from the latest status event", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id, { title: "Biology 101" });

    await testDb.db.insert(schema.packStatusEvents).values({
      studyPackId: pack.id,
      status: "pending",
      payload: {},
    });
    await testDb.db.insert(schema.packStatusEvents).values({
      studyPackId: pack.id,
      status: "generating",
      payload: { section: "flashcards" },
    });

    const res = await request(app).get(`/packs/${pack.id}`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body).toMatchObject({
      id: pack.id,
      title: "Biology 101",
      sourceType: "text",
      status: "generating",
    });
    expect(res.body.createdAt).toBeDefined();
  });

  it("returns status 'pending' when no events exist yet", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    const res = await request(app).get(`/packs/${pack.id}`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body.status).toBe("pending");
  });

  it("reflects the latest event when multiple events exist", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    const statuses = ["pending", "generating", "done"] as const;
    for (const status of statuses) {
      await testDb.db.insert(schema.packStatusEvents).values({
        studyPackId: pack.id,
        status,
        payload: {},
      });
    }

    const res = await request(app).get(`/packs/${pack.id}`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body.status).toBe("done");
  });
});

describe("GET /packs/:id/outputs", () => {
  const testDb = useTestDb();

  beforeEach(() => {
    currentDb = testDb.db;
  });

  it("returns an empty array when no outputs exist", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    const res = await request(app).get(`/packs/${pack.id}/outputs`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body).toMatchObject({ outputs: [] });
  });

  it("returns outputs for the pack with type, status, and content", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    await testDb.db.insert(schema.outputs).values({
      studyPackId: pack.id,
      type: "summary",
      status: "done",
      content: { overview: "A brief overview." },
    });

    const res = await request(app).get(`/packs/${pack.id}/outputs`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body.outputs).toHaveLength(1);
    expect(res.body.outputs[0]).toMatchObject({
      type: "summary",
      status: "done",
      content: { overview: "A brief overview." },
    });
  });

  it("returns multiple outputs for the same pack", async () => {
    const user = await createUser(testDb.db);
    const pack = await createStudyPack(testDb.db, user.id);

    await testDb.db.insert(schema.outputs).values([
      { studyPackId: pack.id, type: "summary", status: "done", content: {} },
      { studyPackId: pack.id, type: "flashcards", status: "pending", content: {} },
    ]);

    const res = await request(app).get(`/packs/${pack.id}/outputs`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body.outputs).toHaveLength(2);
    const types = res.body.outputs.map((o: any) => o.type);
    expect(types).toContain("summary");
    expect(types).toContain("flashcards");
  });

  it("does not return outputs belonging to a different pack", async () => {
    const user = await createUser(testDb.db);
    const pack1 = await createStudyPack(testDb.db, user.id);
    const pack2 = await createStudyPack(testDb.db, user.id);

    await testDb.db.insert(schema.outputs).values({
      studyPackId: pack2.id,
      type: "glossary",
      status: "done",
      content: {},
    });

    const res = await request(app).get(`/packs/${pack1.id}/outputs`).set("Authorization", `Bearer ${authHeader()}`).expect(200);

    expect(res.body.outputs).toHaveLength(0);
  });
});
