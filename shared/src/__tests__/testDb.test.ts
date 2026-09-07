import { describe, it, expect } from "vitest";
import { useTestDb, createUser, createStudyPack, seedBaseData } from "../test/index.js";

describe("useTestDb", () => {
  const ctx = useTestDb();

  it("inserts and reads within a transaction", async () => {
    const user = await createUser(ctx.db);
    expect(user.id).toBeDefined();
    expect(user.email).toMatch(/@example\.com$/);
  });

  it("transaction is isolated — previous test's user is not visible", async () => {
    // If rollback works, this test starts with a clean slate
    const { db } = ctx;
    const users = await db.query.users.findMany();
    expect(users).toHaveLength(0);
  });

  it("factory defaults compose correctly", async () => {
    const user = await createUser(ctx.db);
    const pack = await createStudyPack(ctx.db, user.id, { title: "Custom Title" });
    expect(pack.userId).toBe(user.id);
    expect(pack.title).toBe("Custom Title");
  });

  it("seedBaseData inserts model and templates", async () => {
    const { modelName, templateIds } = await seedBaseData(ctx.db);
    expect(modelName).toBe("test-model");
    expect(Object.keys(templateIds)).toHaveLength(8);
    expect(templateIds["flashcards"]).toBeDefined();
  });
});
