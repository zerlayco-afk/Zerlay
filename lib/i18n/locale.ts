// Pure locale helpers (no imports), so unit tests and any module can use them.
export const LOCALES = ["en", "az", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
/** Cookie that remembers the chosen language (also read by i18n/request.ts). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** Picks the best supported language from an Accept-Language header ("ru-RU,ru;q=0.9,en;q=0.8"). */
export function fromAcceptLanguage(h: string | null): Locale | null {
  if (!h) return null;
  const ranked = h
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  return ranked.map((r) => r.lang).find((l): l is Locale => (LOCALES as readonly string[]).includes(l)) ?? null;
}

export function asLocale(v: string | null | undefined): Locale {
  return (LOCALES as readonly string[]).includes(v ?? "") ? (v as Locale) : "en";
}

/** BCP 47 tag for Intl date and number formatting. */
export function intlLocale(locale: string): string {
  return locale === "ru" ? "ru-RU" : locale === "az" ? "az-Latn-AZ" : "en-GB";
}

/** Default level names (lib/server/config.ts). Only these get translated; names an admin changed are shown as they are. */
const DEFAULT_LEVEL_NAMES = ["Beginner", "Starter", "Builder", "Achiever", "Performer", "Advanced", "Expert", "Master", "Elite", "Legend"];
export function levelKey(level: number, name: string): string | null {
  return DEFAULT_LEVEL_NAMES[level - 1] === name ? `levels.${level}` : null;
}

/* Azerbaijani formatting by hand: many browsers (Android Chrome, headless Chromium) ship ICU without
   "az" data and print "M12 6" instead of "6 dek". Node has full ICU, so the server would render a
   different string and React hydration would fail. These helpers give the same output everywhere. */
const AZ_MON = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"];
const AZ_MONTH = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const AZ_WD = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];
const EN_WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const AZ_WD_SHORT = ["B.", "B.e.", "Ç.a.", "Ç.", "C.a.", "C.", "Ş."];

export type DayStyle = { weekday?: boolean; shortWeekday?: boolean; year?: boolean; time?: boolean; long?: boolean };

/** "6 Dec", "Sunday 6 Dec", "6 Dec 2026, 14:05" in the given language. Date-only strings ("2026-12-06") are read as that calendar day. */
export function fmtDay(v: string | Date, locale: string, o: DayStyle = {}, timeZone?: string): string {
  const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : new Date(v);
  const tz = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? "UTC" : timeZone;
  if (locale !== "az") {
    return d.toLocaleString(intlLocale(locale), {
      weekday: o.weekday ? "long" : o.shortWeekday ? "short" : undefined, day: "numeric", month: o.long ? "long" : "short", year: o.year ? "numeric" : undefined,
      hour: o.time ? "2-digit" : undefined, minute: o.time ? "2-digit" : undefined, timeZone: tz,
    });
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz })
      .formatToParts(d).map((p) => [p.type, p.value]),
  );
  const mon = (o.long ? AZ_MONTH : AZ_MON)[Number(parts.month) - 1];
  const wd = EN_WD.indexOf(parts.weekday);
  return `${o.weekday ? `${AZ_WD[wd]}, ` : o.shortWeekday ? `${AZ_WD_SHORT[wd]}, ` : ""}${Number(parts.day)} ${mon}${o.year ? ` ${parts.year}` : ""}${o.time ? `, ${parts.hour}:${parts.minute}` : ""}`;
}

/** Short weekday names, Monday first ("Mon", "Пн", "B.e."). */
export function weekdaysShort(locale: string): string[] {
  if (locale === "az") return [1, 2, 3, 4, 5, 6, 0].map((i) => AZ_WD_SHORT[i]);
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(intlLocale(locale), { weekday: "short", timeZone: "UTC" }));
}

/** "December 2026", "декабрь 2026 г.", "dekabr 2026". */
export function fmtMonthYear(y: number, m: number, locale: string): string {
  if (locale === "az") return `${AZ_MONTH[m - 1]} ${y}`;
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(intlLocale(locale), { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Number with the language's separators (az: "12.345,6", ru: "12 345,6", en: "12,345.6"). */
/** Number formatter that prints the same text on the server (Node) and in the browser. Browsers ship no
 * Azerbaijani number data and fall back to "5,000.5", while Node prints "5.000,5"; so for az we format
 * as en-US and swap the separators, which is the Azerbaijani convention on both sides. */
export function numberFormat(locale: string, o: Intl.NumberFormatOptions = {}): { format: (n: number) => string } {
  if (locale !== "az") { const f = new Intl.NumberFormat(intlLocale(locale), o); return { format: (n) => f.format(n) }; }
  const f = new Intl.NumberFormat("en-US", o);
  return { format: (n) => f.format(n).replace(/[,.]/g, (c) => (c === "," ? "." : ",")) };
}

export function fmtNum(n: number, locale: string): string {
  if (locale !== "az") return n.toLocaleString(intlLocale(locale));
  return n.toLocaleString("en-US").replace(/[,.]/g, (c) => (c === "," ? "." : ","));
}
