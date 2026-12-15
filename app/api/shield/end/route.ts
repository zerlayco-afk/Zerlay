import { z } from "zod";
import { deviceUser, endShieldSession, shieldState } from "@/lib/server/shield";
import { json } from "../_util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Emergency exit from a device: ends the shielded session without XP. */
export async function POST(req: Request) {
  const d = await deviceUser(req.headers.get("authorization"));
  if (!d) return json({ ok: false, error: "unauthorized" }, 401);
  let sessionId: string;
  try { sessionId = z.object({ sessionId: z.uuid() }).parse(await req.json()).sessionId; } catch { return json({ ok: false, error: "bad_request" }, 400); }
  const ended = await endShieldSession(d.user_id, sessionId);
  return json({ ok: true, ended, ...(await shieldState(d.user_id)) });
}
