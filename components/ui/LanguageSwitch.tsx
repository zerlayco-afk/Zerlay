"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import { setVisitorLocale } from "@/lib/actions/locale";

const NAMES = [["en", "English"], ["az", "Azərbaycan dili"], ["ru", "Русский"]] as const;

/** Language picker for signed-out pages. Saves a cookie and re-renders the page in the chosen language. */
export function LanguageSwitch({ locale, label, className = "" }: { locale: string; label: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className={`relative inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong pl-3 pr-2 text-[13px] text-fg-2 ${pending ? "opacity-60" : ""} ${className}`}>
      <Languages className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <select value={locale} disabled={pending} onChange={(e) => { const v = e.target.value; start(async () => { await setVisitorLocale(v); router.refresh(); }); }}
        className="cursor-pointer appearance-none bg-transparent pr-1 text-[13px] text-fg-2 focus:outline-none">
        {NAMES.map(([v, n]) => <option key={v} value={v} lang={v} className="bg-ink-900 text-fg">{n}</option>)}
      </select>
    </label>
  );
}
