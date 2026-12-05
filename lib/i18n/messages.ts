// Minimal message lookup used by the Living Galaxy until the site-wide i18n phase (next-intl) lands.
// Same files (messages/{en,az,ru}.json), so nothing has to be redone later.
import en from "@/messages/en.json";
import ru from "@/messages/ru.json";
import az from "@/messages/az.json";

export const LOCALES = ["en", "az", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
type Tree = { [k: string]: string | Tree };

const ALL: Record<Locale, Tree> = { en: en as unknown as Tree, ru: ru as unknown as Tree, az: az as unknown as Tree };

export function asLocale(v: string | null | undefined): Locale {
  return (LOCALES as readonly string[]).includes(v ?? "") ? (v as Locale) : "en";
}

function lookup(tree: Tree, key: string): string | undefined {
  let cur: string | Tree | undefined = tree;
  for (const part of key.split(".")) {
    if (!cur || typeof cur === "string") return undefined;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : undefined;
}

/** Returns a translator bound to one locale and a namespace. Falls back to English, then to the key. */
export function translator(locale: Locale, ns = "") {
  return (key: string, vars: Record<string, string | number> = {}) => {
    const full = ns ? `${ns}.${key}` : key;
    const s = lookup(ALL[locale], full) ?? lookup(ALL.en, full) ?? full;
    return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  };
}

/** The galaxy namespace as a plain object, for passing from a server component to client components. */
export function galaxyMessages(locale: Locale): Tree {
  return (ALL[locale].galaxy ?? ALL.en.galaxy) as Tree;
}
export type MessageTree = Tree;
