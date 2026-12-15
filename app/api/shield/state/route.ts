import { deviceUser, shieldState } from "@/lib/server/shield";
import { json } from "../_util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What a connected device should block right now. Bearer device token only; no cookies. */
export async function GET(req: Request) {
  const d = await deviceUser(req.headers.get("authorization"));
  if (!d) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, ...(await shieldState(d.user_id)) });
}
