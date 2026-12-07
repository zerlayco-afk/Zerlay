"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LOCALE_COOKIE, LOCALES } from "@/lib/i18n/locale";
import { getUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";

/**
 * Switches the interface language (AZ / RU / ENG toggle). Always saves the cookie; for a signed-in
 * user it also saves the choice on the account, which wins over the cookie on every device.
 */
export async function setVisitorLocale(locale: string) {
  if (!(LOCALES as readonly string[]).includes(locale)) return { ok: false as const };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const user = await getUser();
  if (user) {
    await sql`update users set locale = ${locale} where id = ${user.id}`;
    revalidatePath("/app", "layout");
  }
  return { ok: true as const };
}
