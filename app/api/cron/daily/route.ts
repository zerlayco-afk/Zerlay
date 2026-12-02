import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runDaily } from "@/lib/server/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily jobs. Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET" (see vercel.json).
 * Without CRON_SECRET configured the endpoint refuses to run.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const forceWeekly = new URL(req.url).searchParams.get("weekly") === "force";
  const r = await runDaily({ forceWeekly });
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
