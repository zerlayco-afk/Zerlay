/** Public landing page URLs per language: English at "/", the others under their own prefix. */
export const LANDING_LOCALES = ["en", "ru", "az"] as const;
export type LandingLocale = (typeof LANDING_LOCALES)[number];

export function homePath(locale: string): string {
  return locale === "ru" || locale === "az" ? `/${locale}` : "/";
}

/** hreflang alternates for the landing page, relative to metadataBase. */
export const LANDING_ALTERNATES = { en: "/", ru: "/ru", az: "/az", "x-default": "/" } as const;
