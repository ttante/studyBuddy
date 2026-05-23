import postgres from "postgres";

export function createDb(url: string) {
  return postgres(url, {
    prepare: false, // required for PgBouncer transaction-pool mode
  });
}

export type Db = ReturnType<typeof createDb>;
