"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setVisitorLocale } from "@/lib/actions/locale";

const LANGS = [
  { v: "az", code: "AZ", name: "Azərbaycan dili" },
  { v: "ru", code: "RU", name: "Русский" },
  { v: "en", code: "ENG", name: "English" },
] as const;

/**
 * AZ / RU / ENG toggle. Saves the choice (cookie, and the account when signed in), then either opens
 * the page's URL for that language (`paths`, used by the landing page: /, /ru, /az) or re-renders.
 * `compact` is kept for older call sites; the toggle is always the short codes.
 */
export function LanguageSwitch({ locale, label, className = "", paths }: { locale: string; label: string; className?: string; paths?: Record<string, string>; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (v: string) => {
    if (v === locale || pending) return;
    start(async () => { await setVisitorLocale(v); if (paths?.[v]) window.location.assign(paths[v]); else router.refresh(); }); // full load so <html lang> follows
  };
  return (
    <div role="group" aria-label={label} className={`inline-flex h-11 shrink-0 items-center rounded-full sm:h-9 border border-line-strong p-0.5 text-[12px] font-medium ${pending ? "opacity-60" : ""} ${className}`}>
      {LANGS.map(({ v, code, name }) => (
        <button key={v} type="button" lang={v} title={name} aria-label={name} aria-pressed={locale === v} disabled={pending} onClick={() => pick(v)}
          className={`h-full min-w-11 rounded-full px-2.5 transition-colors sm:min-w-0 ${locale === v ? "bg-violet/20 text-fg" : "text-muted hover:text-fg"}`}>
          {code}
        </button>
      ))}
    </div>
  );
}
