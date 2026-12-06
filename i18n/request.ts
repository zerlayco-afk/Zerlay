import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { LOCALES, LOCALE_COOKIE, fromAcceptLanguage, type Locale } from "@/lib/i18n/messages";
import { getUser } from "@/lib/server/auth";

const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/**
 * Language for this request, in order: an explicit URL locale (public pages, later), the signed-in
 * user's saved choice, the language cookie, the browser's Accept-Language, then English.
 * Only pages that call next-intl's server APIs run this, so static public pages stay static.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const fromUrl = await requestLocale;
  let locale: Locale | null = isLocale(fromUrl) ? fromUrl : null;
  if (!locale) {
    const user = await getUser().catch(() => null);
    if (user && isLocale(user.locale)) locale = user.locale;
  }
  if (!locale) {
    const c = (await cookies()).get(LOCALE_COOKIE)?.value;
    locale = isLocale(c) ? c : fromAcceptLanguage((await headers()).get("accept-language")) ?? "en";
  }
  const messages = (await import(`../messages/${locale}.json`)).default;
  return { locale, messages };
});
