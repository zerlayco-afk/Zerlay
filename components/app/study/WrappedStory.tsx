"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Copy, Check, Play, X } from "lucide-react";

export type Slide = { kicker: string; big: string; sub?: string };
type Labels = { play: string; label: string; close: string; next: string; back: string; copy: string; copied: string; step: string };

/** Full-screen, step-by-step recap of the numbers the page already shows (no new data, no auto-advance). */
export function WrappedStory({ slides, summary, labels }: { slides: Slide[]; summary: string; labels: Labels }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const last = slides.length - 1;
  const go = useCallback((d: number) => setI((v) => Math.min(last, Math.max(0, v + d))), [last]);
  const close = useCallback(() => { setOpen(false); opener.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, go, close]);

  async function copy() {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  }

  const s = slides[i];
  return (
    <>
      <button ref={opener} type="button" onClick={() => { setI(0); setCopied(false); setOpen(true); }}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet px-4 text-[14px] font-medium text-on-accent transition-colors hover:bg-violet-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet">
        <Play className="size-4" aria-hidden="true" />{labels.play}
      </button>
      {open ? createPortal(
        <div ref={dialog} role="dialog" aria-modal="true" aria-label={labels.label} tabIndex={-1} data-testid="wrapped-story"
          className="fixed inset-0 z-[200] flex flex-col bg-[radial-gradient(120%_80%_at_20%_0%,color-mix(in_srgb,var(--color-violet)_55%,#120a24)_0%,#0d0a18_60%)] text-white outline-none">
          <div className="mx-auto flex w-full max-w-xl items-center gap-1.5 px-4 pt-4" aria-hidden="true">
            {slides.map((_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-white" : "bg-white/25"}`} />)}
          </div>
          <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pt-3">
            <span className="text-[12.5px] text-white/70">{labels.step.replace("{i}", String(i + 1)).replace("{n}", String(slides.length))}</span>
            <button type="button" onClick={close} aria-label={labels.close} className="grid size-10 place-items-center rounded-full hover:bg-white/10"><X className="size-5" /></button>
          </div>
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 pb-6" aria-live="polite">
            <p key={`k${i}`} className="motion-safe:animate-[bubble-in_.4s_ease-out] text-[15px] font-medium uppercase tracking-[0.12em] text-white/75">{s.kicker}</p>
            <p key={`b${i}`} className="motion-safe:animate-[bubble-in_.5s_ease-out] mt-3 break-words font-display text-[44px] font-semibold leading-[1.05] sm:text-[60px]">{s.big}</p>
            {s.sub ? <p key={`s${i}`} className="motion-safe:animate-[bubble-in_.6s_ease-out] mt-4 text-[17px] leading-relaxed text-white/80">{s.sub}</p> : null}
            {i === last ? (
              <button type="button" onClick={copy} className="mt-8 inline-flex h-11 w-fit items-center gap-2 rounded-xl bg-white px-4 text-[14px] font-medium text-[#1a1030] hover:bg-white/90">
                {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}{copied ? labels.copied : labels.copy}
              </button>
            ) : null}
          </div>
          <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={() => go(-1)} disabled={i === 0} className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-[14px] hover:bg-white/10 disabled:opacity-30">
              <ChevronLeft className="size-4" aria-hidden="true" />{labels.back}
            </button>
            {i < last ? (
              <button type="button" onClick={() => go(1)} className="inline-flex h-11 items-center gap-1 rounded-xl bg-white/15 px-4 text-[14px] font-medium hover:bg-white/25">
                {labels.next}<ChevronRight className="size-4" aria-hidden="true" />
              </button>
            ) : (
              <button type="button" onClick={close} className="inline-flex h-11 items-center rounded-xl bg-white/15 px-4 text-[14px] font-medium hover:bg-white/25">{labels.close}</button>
            )}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
