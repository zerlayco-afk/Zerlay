import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { clientIp, createSession } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { clientId, exchangeCode, googleConfigured, GoogleSignInError, resolveGoogleUser, takeFlow, visitorLocaleForGoogle } from "@/lib/server/google";
import { decodeJwtPayload, validateIdTokenClaims, type GoogleErrorCode } from "@/lib/google-claims";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Google sends the visitor back here. A session is created only after every server-side check passes.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const flow = await takeFlow(); // single use: the cookie is cleared whatever happens next
  const back = flow?.m === "signup" ? "/signup" : "/login";
  function fail(code: GoogleErrorCode): never { redirect(`${back}?error=google_${code}`); }

  if (!googleConfigured()) fail("config");
  if (!(await rateLimit(`google-callback:${await clientIp()}`, 30, 900))) fail("rate");
  const err = q.get("error");
  if (err) fail(err === "access_denied" ? "cancelled" : "failed");
  const code = q.get("code"), state = q.get("state");
  if (!flow || !code || !state || !same(state, flow.s)) fail("state");

  const idToken = await exchangeCode(code, flow.v);
  if (!idToken) fail("token");
  const check = validateIdTokenClaims(decodeJwtPayload(idToken), { clientId: clientId(), nonce: flow.n, now: Math.floor(Date.now() / 1000) });
  if (!check.ok) {
    console.warn("[google] rejected ID token:", check.reason);
    fail(check.reason === "unverified" ? "unverified" : "claims");
  }

  let target = "/app";
  try {
    const { userId, outcome } = await resolveGoogleUser(check.profile, { tz: flow.tz, locale: await visitorLocaleForGoogle() });
    await createSession(userId);
    if (outcome === "linked_reset") target = "/app/settings?google=reset";
    else if (outcome === "linked") target = "/app/settings?google=linked";
  } catch (e) {
    if (e instanceof GoogleSignInError) fail(e.code);
    console.error("[google] sign-in failed", (e as Error).message);
    fail("failed");
  }
  redirect(target);
}
