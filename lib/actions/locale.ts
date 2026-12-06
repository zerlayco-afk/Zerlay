"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, LOCALES } from "@/lib/i18n/locale";

/** Language choice for signed-out pages (login, signup). Signed-in users change it in Settings, which also saves it on the account. */
export async function setVisitorLocale(locale: string) {
  if (!(LOCALES as readonly string[]).includes(locale)) return { ok: false as const };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return { ok: true as const };
}
