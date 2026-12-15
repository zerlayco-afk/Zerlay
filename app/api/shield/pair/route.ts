import { z } from "zod";
import { redeemPairCode } from "@/lib/server/shield";
import { rateLimit } from "@/lib/server/rate-limit";
import { parsePairCode } from "@/lib/shield";
import { json } from "../_util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ code: z.string().max(20), kind: z.enum(["extension", "ios", "android"]).default("extension"), label: z.string().max(60).default("") });

/** Connects a browser extension or phone app: a one-time code from /app/focus becomes a device token. */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!(await rateLimit(`shield-pair:${ip}`, 10, 600))) return json({ ok: false, error: "too_many" }, 429);
  let body: z.infer<typeof Body>;
  try { body = Body.parse(await req.json()); } catch { return json({ ok: false, error: "bad_request" }, 400); }
  const code = parsePairCode(body.code);
  if (!code) return json({ ok: false, error: "bad_code" }, 400);
  const token = await redeemPairCode(code, body.kind, body.label.trim());
  if (!token) return json({ ok: false, error: "bad_code" }, 400);
  return json({ ok: true, token });
}
