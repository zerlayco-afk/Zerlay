import { redirect } from "next/navigation";
import { clientIp } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { authEndpoint, clientId, googleConfigured, redirectUri, saveFlow } from "@/lib/server/google";
import { pkceChallenge, randomToken } from "@/lib/google-claims";

export const dynamic = "force-dynamic";

// Starts "Sign in with Google": new state, nonce and PKCE verifier in a 10-minute httpOnly cookie, then off to Google.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const mode = q.get("mode") === "signup" ? "signup" : "login";
  if (!googleConfigured()) redirect(`/${mode}?error=google_config`);
  if (!(await rateLimit(`google-start:${await clientIp()}`, 30, 900))) redirect(`/${mode}?error=google_rate`);
  const flow = { s: randomToken(), n: randomToken(), v: randomToken(), m: mode, tz: (q.get("tz") ?? "").slice(0, 64) } as const;
  await saveFlow(flow);
  const url = new URL(authEndpoint());
  url.search = new URLSearchParams({
    client_id: clientId(), redirect_uri: redirectUri(), response_type: "code", scope: "openid email profile",
    state: flow.s, nonce: flow.n, code_challenge: pkceChallenge(flow.v), code_challenge_method: "S256", prompt: "select_account",
  }).toString();
  redirect(url.toString());
}
