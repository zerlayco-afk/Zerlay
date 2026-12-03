import { sql } from "@/lib/server/db";

export const dynamic = "force-dynamic";

// Public health check for the deploy: says whether the database answers and which migration it is on.
// It returns only error codes (never hostnames, users or connection strings).
export async function GET() {
  const started = Date.now();
  try {
    const [row] = await sql<{ latest: string | null; count: number }[]>`
      select max(name) as latest, count(*)::int as count from schema_migrations`;
    return Response.json({ ok: true, db: "ok", migrations: row?.count ?? 0, latest: row?.latest ?? null, ms: Date.now() - started });
  } catch (e) {
    const err = e as { code?: string; errno?: string; severity?: string };
    return Response.json({ ok: false, db: "error", code: err.code ?? err.errno ?? "unknown", ms: Date.now() - started }, { status: 503 });
  }
}
