/**
 * Client side of the early-access waitlist.
 * The form only shows "You're on the list" when the server confirms the row was saved.
 */
export type WaitlistInput = { email: string; firstName?: string; company?: string };

export type WaitlistResult =
  | { status: "saved" }
  | { status: "already" }
  /** No waitlist backend reachable: "preview" = no API at all (static preview), "not_configured" = API without Supabase keys. */
  | { status: "offline"; reason: "preview" | "not_configured" }
  | { status: "error"; message: string };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | null {
  if (!email.trim()) return "Enter your email address.";
  if (!EMAIL_RE.test(email.trim()) || email.length > 254) return "Enter a valid email address, like name@example.com.";
  return null;
}

/**
 * NEXT_PUBLIC_WAITLIST_ENDPOINT:
 *   unset   -> "/api/waitlist" (this app's server route, which writes to Supabase)
 *   "none"  -> static preview build with no server: skip the request entirely
 *   a URL   -> post to another endpoint (e.g. a Supabase Edge Function)
 */
const ENDPOINT = process.env.NEXT_PUBLIC_WAITLIST_ENDPOINT || "/api/waitlist";

export async function joinWaitlist(input: WaitlistInput, endpoint = ENDPOINT): Promise<WaitlistResult> {
  if (endpoint === "none") {
    await new Promise((r) => setTimeout(r, 600)); // keep the loading state visible
    return { status: "offline", reason: "preview" };
  }
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    // No server behind this page (static preview) or the network is down.
    return { status: "offline", reason: "preview" };
  }

  const json = (await res.json().catch(() => null)) as { ok?: boolean; already?: boolean; code?: string; error?: string } | null;

  if (res.ok && json?.ok === true) return json.already ? { status: "already" } : { status: "saved" };
  if (json?.code === "not_configured") return { status: "offline", reason: "not_configured" };
  // A response that isn't from our API (404/405/501 from a static host) means there is no backend here.
  if (!json) return { status: "offline", reason: "preview" };
  return { status: "error", message: json.error || "Your sign-up wasn’t saved. Please try again." };
}
