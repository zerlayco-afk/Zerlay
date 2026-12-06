// Shared locale helpers. Pages use next-intl (i18n/request.ts); the galaxy also uses translator() below.
import en from "@/messages/en.json";
import ru from "@/messages/ru.json";
import az from "@/messages/az.json";

export { LOCALES, LOCALE_COOKIE, fromAcceptLanguage, asLocale, type Locale } from "./locale";
import type { Locale } from "./locale";

type Tree = { [k: string]: string | Tree };

const ALL: Record<Locale, Tree> = { en: en as unknown as Tree, ru: ru as unknown as Tree, az: az as unknown as Tree };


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
