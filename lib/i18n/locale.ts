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
