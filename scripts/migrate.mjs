// Applies supabase/migrations/*.sql in order, once each. Usage: DATABASE_URL=... node scripts/migrate.mjs
import postgres from "postgres";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
// Runs on every start (npm start): already-applied files are skipped, so this is a no-op once the database is current.
// If it fails, the app still starts (npm start uses ";"), and the error is in the deploy log.
const sql = postgres(url, { max: 1, onnotice: () => {}, prepare: !/pooler\.supabase\.com:6543/.test(url) });
const dir = join(process.cwd(), "supabase/migrations");
await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(file)) continue;
  const text = readFileSync(join(dir, file), "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(text);
    await tx`insert into schema_migrations (name) values (${file})`;
  });
  console.log("applied", file);
}
await sql.end();
