"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, RefreshCw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Later, type LaterMood } from "./Later";

export const LATER_QUOTES = 12;
const MOODS: LaterMood[] = ["happy", "excited", "happy", "worried"];

/** One random quote number, never the same twice in a row. */
export function nextQuote(prev: number) {
  let n = prev;
  while (n === prev) n = 1 + Math.floor(Math.random() * LATER_QUOTES);
  return n;
}

/**
 * Later floats in the corner of every app page. Tap him: he bounces and says a motivating line,
 * with a button to talk to him (the AI coach). Hidden on home (Later is in the coach card there), on calm focus screens and on the coach page.
 */
export function LaterBuddy() {
  const t = useTranslations("later");
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(0);
  const [bounce, setBounce] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey); document.addEventListener("mousedown", onDoc);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDoc); };
  }, [open]);

  // Home already shows Later in the coach card; focus screens stay calm; the coach page is Later himself.
  if (path === "/app" || /^\/app\/(focus|execute|coach)(\/|$)/.test(path)) return null;

  const tap = () => { setQ((p) => nextQuote(p)); setBounce((b) => b + 1); setOpen(true); };
  const mood = MOODS[q % MOODS.length];

  return (
    <div ref={box} className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-3 z-40 flex flex-col items-end lg:bottom-6 lg:right-6" data-testid="later-buddy">
      {open && q ? (
        <div role="status" className="later-bubble mb-2 w-[min(280px,calc(100vw-24px))] rounded-2xl rounded-br-md border border-line-strong bg-ink-900 p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-violet-3">{t("name")}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label={t("close")} className="-mr-2 -mt-2 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg"><X className="size-4" /></button>
          </div>
          <p className="mt-1 text-[15px] font-medium leading-snug text-fg" data-testid="later-quote">{t(`q${q}`)}</p>
          <div className="mt-3 flex gap-2">
            <Link href="/app/coach" className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-3 text-[13px] font-semibold text-on-accent transition hover:brightness-110">{t("talk")} <ArrowRight className="size-3.5" aria-hidden="true" /></Link>
            <button type="button" onClick={tap} aria-label={t("another")} title={t("another")} className="grid size-10 place-items-center rounded-xl border border-line-strong text-fg-2 hover:text-fg"><RefreshCw className="size-4" /></button>
          </div>
        </div>
      ) : null}
      <button type="button" onClick={tap} aria-label={t("aria")} aria-expanded={open}
        className="rounded-full p-0.5 drop-shadow-[0_8px_16px_rgba(217,74,34,0.35)] transition hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-2">
        <Later size={64} mood={open ? mood : "happy"} bounceKey={bounce} />
      </button>
    </div>
  );
}
