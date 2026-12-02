import { NextResponse } from "next/server";
import { processNotification } from "@/lib/server/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-to-server payment notification (Epoint "result_url", sandbox simulator).
 * Accepts form-encoded or JSON bodies with `data` and `signature`. Every request is logged in
 * payment_events; only signed, matching notifications change anything.
 */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!/^[a-z]{2,20}$/.test(provider)) return NextResponse.json({ error: "Unknown provider" }, { status: 404 });
  let fields: Record<string, string> = {};
  try {
    const type = req.headers.get("content-type") ?? "";
    const raw = await req.text();
    if (raw.length > 20000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    if (type.includes("application/json")) {
      const j = JSON.parse(raw) as Record<string, unknown>;
      fields = Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === "string")) as Record<string, string>;
    } else {
      fields = Object.fromEntries(new URLSearchParams(raw));
    }
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  try {
    const r = await processNotification(provider, fields);
    return NextResponse.json({ outcome: r.outcome }, { status: r.status });
  } catch (e) {
    console.error("[payments] notification failed", provider, e);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 }); // the provider retries
  }
}
