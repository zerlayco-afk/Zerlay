"use client";

import { useEffect } from "react";

/**
 * Keeps <html lang> in step with the page's language (the root layout stays static and says "en"),
 * so screen readers and hyphenation use the right language on /ru, /az and in the app.
 */
export function HtmlLang({ lang }: { lang: string }) {
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return null;
}
