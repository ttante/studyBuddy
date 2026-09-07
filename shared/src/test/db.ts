import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { beforeEach, afterEach } from "vitest";
import * as schema from "../db/schema.js";

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://studybuddy:localdev@localhost:5432/studybuddy_test";

export type TestDb = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Call inside a describe() block. Provides a `db` accessor that is live only
 * within each test. Every test runs inside a transaction that rolls back
 * automatically — no cleanup needed and no test can pollute another.
 *
 *   const { db } = useTestDb();
 *   it("...", async () => { await db().insert(...) });
 */
export function useTestDb() {
  // One connection, one socket — all queries share the same session so
  // BEGIN / ROLLBACK actually wrap them.
  let sql: ReturnType<typeof postgres>;
  let _db: TestDb;

  beforeEach(async () => {
    sql = postgres(TEST_DB_URL, { max: 1, prepare: false });
    _db = drizzle(sql, { schema });
    await sql`BEGIN`;
  });

  afterEach(async () => {
    await sql`ROLLBACK`;
    await sql.end();
  });

  return {
    /** Returns the Drizzle db instance for the current test. */
    get db(): TestDb {
      return _db;
    },
    /** Raw postgres.js client — use for manual SQL in tests. */
    get sql(): ReturnType<typeof postgres> {
      return sql;
    },
  };
}
