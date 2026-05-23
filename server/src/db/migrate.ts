import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("[migrate] DATABASE_URL is required");
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsFolder = join(__dirname, "../../drizzle");

const client = postgres(url, { max: 1, prepare: false });
const db = drizzle(client);

console.log("[migrate] running migrations from", migrationsFolder);
await migrate(db, { migrationsFolder });
await client.end();
console.log("[migrate] done");
