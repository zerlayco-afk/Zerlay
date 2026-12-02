import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Best-effort, per-instance rate limit (5 requests / 10 minutes per IP).
const hits = new Map<string, number[]>();
function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

export async function POST(req: Request) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    // 200 with ok:false keeps browsers from logging a network error; the client reads `code`.
    return NextResponse.json({ ok: false, code: "not_configured", error: "The waitlist is not configured yet." }, { status: 200 });
  }

  let body: { email?: unknown; firstName?: unknown; company?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  // Honeypot filled in: pretend nothing happened, but don't claim it was saved.
  if (typeof body.company === "string" && body.company.trim() !== "") {
    return NextResponse.json({ ok: false, error: "Your sign-up couldn’t be processed." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 80) : "";
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/waitlist`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ email, first_name: firstName || null, source: "website" }),
      cache: "no-store",
    });

    if (res.status === 201 || res.status === 204) {
      return NextResponse.json({ ok: true, already: false }, { status: 201 });
    }
    if (res.status === 409) {
      // Unique index on lower(email): this person is already registered (and that row is saved).
      return NextResponse.json({ ok: true, already: true }, { status: 200 });
    }
    const detail = await res.text().catch(() => "");
    console.error("[waitlist] Supabase insert failed", res.status, detail.slice(0, 300));
    return NextResponse.json({ ok: false, error: "Your sign-up wasn’t saved because of a server error. Please try again later." }, { status: 502 });
  } catch (err) {
    console.error("[waitlist] Supabase request error", err);
    return NextResponse.json({ ok: false, error: "Your sign-up wasn’t saved because of a server error. Please try again later." }, { status: 502 });
  }
}
