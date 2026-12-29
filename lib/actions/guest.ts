"use server";

import { redirect } from "next/navigation";
import { createSession, clientIp, getUser } from "@/lib/server/auth";
import { hasDatabase } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { createGuestAccount } from "@/lib/server/guest";
import { isValidTimezone } from "@/lib/server/time";
import { visitorLocale } from "@/lib/server/locale";

/** "Start free": opens the app in a new guest account, no sign-up form (form action on /start). */
export async function startGuest(formData: FormData) {
  if (!hasDatabase()) redirect("/signup");
  if (await getUser()) redirect("/app/focus");
  const tz = String(formData.get("timezone") ?? "");
  let allowed = false;
  try { allowed = await rateLimit(`guest:${await clientIp()}`, 10, 3600); }
  catch (e) { console.error("[guest]", e); redirect("/signup"); }
  if (!allowed) redirect("/signup?guest=limit");
  let userId: string | null = null;
  try { userId = await createGuestAccount(isValidTimezone(tz) ? tz : "UTC", await visitorLocale()); }
  catch (e) { console.error("[guest]", e); }
  if (!userId) redirect("/signup");
  await createSession(userId);
  redirect("/app/focus?guest=1");
}
