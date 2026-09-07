import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { useTestDb } from "@studybuddy/shared/test";
import { schema } from "@studybuddy/shared";
import { eq } from "drizzle-orm";

let currentDb: any;
vi.mock("../../src/db/index.js", () => ({ get db() { return currentDb; } }));
vi.mock("../../src/queues.js", () => ({ ingestQueue: { add: vi.fn() } }));

const { app } = await import("../../src/app.js");

// ─── helpers ──────────────────────────────────────────────────────────────────

async function register(email = "a@example.com", password = "password123") {
  return request(app).post("/auth/register").send({ email, password });
}

async function login(email = "a@example.com", password = "password123") {
  return request(app).post("/auth/login").send({ email, password });
}

// ─── register ─────────────────────────────────────────────────────────────────

describe("POST /auth/register", () => {
  const testDb = useTestDb();
  beforeEach(() => { currentDb = testDb.db; });

  it("creates a user and returns 201 with access and refresh tokens", async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
  });

  it("stores a bcrypt hash, not plaintext", async () => {
    await register("hash@example.com");
    const [user] = await testDb.db.select().from(schema.users).where(eq(schema.users.email, "hash@example.com"));
    expect(user.passwordHash).not.toBe("password123");
    expect(user.passwordHash).toMatch(/^\$2[ab]\$/);
  });

  it("returns 409 when email is already registered", async () => {
    await register();
    const res = await register();
    expect(res.status).toBe(409);
  });

  it("returns 400 for a missing password", async () => {
    const res = await request(app).post("/auth/register").send({ email: "a@example.com" });
    expect(res.status).toBe(400);
  });

  it("returns 400 for an invalid email", async () => {
    const res = await request(app).post("/auth/register").send({ email: "not-an-email", password: "password123" });
    expect(res.status).toBe(400);
  });

  it("assigns the 'user' role by default", async () => {
    await register("role@example.com");
    const [user] = await testDb.db.select().from(schema.users).where(eq(schema.users.email, "role@example.com"));
    expect(user.role).toBe("user");
  });
});

// ─── login ────────────────────────────────────────────────────────────────────

describe("POST /auth/login", () => {
  const testDb = useTestDb();
  beforeEach(() => { currentDb = testDb.db; });

  it("returns 200 with tokens for valid credentials", async () => {
    await register();
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
  });

  it("returns 401 for wrong password", async () => {
    await register();
    const res = await login("a@example.com", "wrongpassword");
    expect(res.status).toBe(401);
  });

  it("returns 401 for unknown email", async () => {
    const res = await login("nobody@example.com");
    expect(res.status).toBe(401);
  });

  it("updates lastLoginAt on successful login", async () => {
    await register("login@example.com");
    await login("login@example.com");
    const [user] = await testDb.db.select().from(schema.users).where(eq(schema.users.email, "login@example.com"));
    expect(user.lastLoginAt).not.toBeNull();
  });
});

// ─── refresh ──────────────────────────────────────────────────────────────────

describe("POST /auth/refresh", () => {
  const testDb = useTestDb();
  beforeEach(() => { currentDb = testDb.db; });

  it("returns a new access token for a valid refresh token", async () => {
    await register();
    const { body: { refreshToken } } = await login();
    const res = await request(app).post("/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  it("rotates the refresh token — old token is revoked", async () => {
    await register();
    const { body: { refreshToken: oldToken } } = await login();
    await request(app).post("/auth/refresh").send({ refreshToken: oldToken });
    const res = await request(app).post("/auth/refresh").send({ refreshToken: oldToken });
    expect(res.status).toBe(401);
  });

  it("returns a new refresh token alongside the new access token", async () => {
    await register();
    const { body: { refreshToken } } = await login();
    const res = await request(app).post("/auth/refresh").send({ refreshToken });
    expect(res.body.refreshToken).toBeDefined();
    expect(res.body.refreshToken).not.toBe(refreshToken);
  });

  it("returns 401 for a malformed token", async () => {
    const res = await request(app).post("/auth/refresh").send({ refreshToken: "garbage" });
    expect(res.status).toBe(401);
  });

  it("returns 400 when refreshToken field is missing", async () => {
    const res = await request(app).post("/auth/refresh").send({});
    expect(res.status).toBe(400);
  });
});

// ─── logout ───────────────────────────────────────────────────────────────────

describe("POST /auth/logout", () => {
  const testDb = useTestDb();
  beforeEach(() => { currentDb = testDb.db; });

  it("revokes the refresh token and returns 204", async () => {
    await register();
    const { body: { refreshToken } } = await login();
    const res = await request(app).post("/auth/logout").send({ refreshToken });
    expect(res.status).toBe(204);
  });

  it("prevents use of the token after logout", async () => {
    await register();
    const { body: { refreshToken } } = await login();
    await request(app).post("/auth/logout").send({ refreshToken });
    const res = await request(app).post("/auth/refresh").send({ refreshToken });
    expect(res.status).toBe(401);
  });

  it("returns 400 when refreshToken field is missing", async () => {
    const res = await request(app).post("/auth/logout").send({});
    expect(res.status).toBe(400);
  });
});
