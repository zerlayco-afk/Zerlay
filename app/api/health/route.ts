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
    const err = e as { code?: string; errno?: string; message?: string };
    const url = process.env.DATABASE_URL;
    let config = "set";
    if (!url) config = "missing";
    else { try { const u = new URL(url); if (!/^postgres(ql)?:$/.test(u.protocol)) config = "wrong_scheme"; else if (!u.password) config = "no_password"; } catch { config = "invalid_url"; } }
    const kind = /password authentication/i.test(err.message ?? "") ? "auth_failed" : /ENOTFOUND|getaddrinfo/i.test(err.message ?? "") ? "host_not_found" : /timeout/i.test(err.message ?? "") ? "timeout" : undefined;
    return Response.json({ ok: false, db: "error", config, code: err.code ?? err.errno ?? kind ?? "unknown", ms: Date.now() - started }, { status: 503 });
  }
}
