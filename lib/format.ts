import { fmtDay } from "@/lib/i18n/locale";

/** One date style across the app: "2 Dec 2026" and "2 Dec 2026, 06:32". Pass the user's timezone when rendering on the server. */
export function fmtDate(v: string | Date, timeZone?: string, locale = "en-GB") {
  if (locale.startsWith("az")) return fmtDay(v, "az", { year: true }, timeZone);
  return new Date(v).toLocaleDateString(locale === "ru" ? "ru-RU" : locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric", timeZone });
}
export function fmtDateTime(v: string | Date, timeZone?: string, locale = "en-GB") {
  if (locale.startsWith("az")) return fmtDay(v, "az", { year: true, time: true }, timeZone);
  return new Date(v).toLocaleString(locale === "ru" ? "ru-RU" : locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
}
