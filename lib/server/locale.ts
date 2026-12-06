import { cookies, headers } from "next/headers";
import { LOCALES, LOCALE_COOKIE, fromAcceptLanguage, type Locale } from "@/lib/i18n/locale";

/** Language for a new account: the language cookie, else the browser's, else English. */
export async function visitorLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (c && (LOCALES as readonly string[]).includes(c)) return c as Locale;
  return fromAcceptLanguage((await headers()).get("accept-language")) ?? "en";
}
