"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import { setVisitorLocale } from "@/lib/actions/locale";

const NAMES = [["en", "English"], ["az", "Azərbaycan dili"], ["ru", "Русский"]] as const;

/**
 * Language picker for signed-out pages. Saves a cookie, then either opens the page's URL for that
 * language (`paths`, used by the landing page: /, /ru, /az) or re-renders the current page.
 */
/** `compact` shows the language code (EN, AZ, RU) instead of the name, for tight headers. */
export function LanguageSwitch({ locale, label, className = "", paths, compact = false }: { locale: string; label: string; className?: string; paths?: Record<string, string>; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={`relative inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong pl-3 pr-2 text-[13px] text-fg-2 ${pending ? "opacity-60" : ""} ${className}`}>
      <Languages className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <select value={locale} disabled={pending} onChange={(e) => { const v = e.target.value; start(async () => { await setVisitorLocale(v); if (paths?.[v]) router.push(paths[v]); else router.refresh(); }); }}
        className="cursor-pointer appearance-none bg-transparent pr-1 text-[13px] text-fg-2 focus:outline-none">
        {NAMES.map(([v, n]) => <option key={v} value={v} lang={v} label={compact ? v.toUpperCase() : n} className="bg-ink-900 text-fg">{compact ? v.toUpperCase() : n}</option>)}
      </select>
    </label>
  );
}
