"use server";

import { redirect } from "next/navigation";
import { createSession, clientIp } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { createDemoAccount, demoAvailable } from "@/lib/server/demo";
import { isValidTimezone } from "@/lib/server/time";
import { visitorLocale } from "@/lib/server/locale";

/** Opens the real app in a fresh demo account (form action on /demo). */
export async function startDemo(formData: FormData) {
  const tz = String(formData.get("timezone") ?? "");
  // Without a working database the live demo can't start: send visitors to the browser-only tour instead of an error page.
  if (!(await demoAvailable())) redirect("/demo/tour");
  let allowed = false;
  try { allowed = await rateLimit(`demo:${await clientIp()}`, 6, 3600); }
  catch (e) { console.error("[demo]", e); redirect("/demo?error=failed"); }
  if (!allowed) redirect("/demo?error=limit");
  let userId: string | null;
  try { userId = await createDemoAccount(isValidTimezone(tz) ? tz : "UTC", await visitorLocale()); }
  catch (e) { console.error("[demo]", e); redirect("/demo?error=failed"); }
  if (!userId) redirect("/demo?error=busy");
  await createSession(userId);
  redirect("/app?demo=1");
}
