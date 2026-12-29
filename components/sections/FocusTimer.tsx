"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";

export const FOCUS_EVENT = "zerlay:focus-start";
export type FocusStartDetail = { label?: string; minutes?: number };

const PRESETS = [25, 15, 5] as const;
const C = 2 * Math.PI * 42;

type Props = {
  label: string;
  onComplete: (minutes: number) => void;
  onStatusChange?: (running: boolean) => void;
};

/** Working focus timer: start, pause, reset, presets. Uses timestamps so it stays accurate in background tabs. */
export function FocusTimer({ label, onComplete, onStatusChange }: Props) {
  const t = useTranslations("land.timer");
  const u = useTranslations("land.u");
  const [preset, setPreset] = useState<number>(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const [customLabel, setCustomLabel] = useState<string | null>(null);
  const endAt = useRef<number | null>(null);
  const presetRef = useRef(preset);
  presetRef.current = preset;

  const total = preset * 60;

  const start = useCallback((secs?: number) => {
    const r = secs ?? remaining;
    endAt.current = Date.now() + r * 1000;
    setJustDone(false);
    setRunning(true);
  }, [remaining]);

  const pause = useCallback(() => {
    if (endAt.current) setRemaining(Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000)));
    endAt.current = null;
    setRunning(false);
  }, []);

  const reset = useCallback((mins = presetRef.current) => {
    endAt.current = null;
    setRunning(false);
    setRemaining(mins * 60);
  }, []);

  useEffect(() => { onStatusChange?.(running); }, [running, onStatusChange]);

  // tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (!endAt.current) return;
      const r = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      setRemaining(r);
      if (r <= 0) {
        endAt.current = null;
        setRunning(false);
        setJustDone(true);
        setCustomLabel(null);
        onComplete(presetRef.current);
        setRemaining(presetRef.current * 60);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running, onComplete]);

  // started from elsewhere on the page (e.g. the assistant demo)
  useEffect(() => {
    const onStart = (e: Event) => {
      const d = (e as CustomEvent<FocusStartDetail>).detail || {};
      const mins = d.minutes && PRESETS.includes(d.minutes as (typeof PRESETS)[number]) ? d.minutes : presetRef.current;
      setPreset(mins);
      if (d.label) setCustomLabel(d.label);
      endAt.current = Date.now() + mins * 60 * 1000;
      setRemaining(mins * 60);
      setJustDone(false);
      setRunning(true);
    };
    window.addEventListener(FOCUS_EVENT, onStart);
    return () => window.removeEventListener(FOCUS_EVENT, onStart);
  }, []);

  const toggle = () => (running ? pause() : start());
  const pct = 1 - remaining / total;
  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const status = justDone ? t("done") : running ? t("focus") : remaining < total ? t("paused") : t("ready");

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-label={t("aria", { action: running ? t("pauseA") : t("startA"), mm, ss })}
        className="group relative mx-auto block size-[124px] rounded-full focus-visible:outline-offset-4"
      >
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="42" fill="none" className="stroke-fg/10" strokeWidth="6" />
          <circle cx="50" cy="50" r="42" fill="none" stroke="url(#focusGrad)" strokeWidth="6" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: "stroke-dashoffset .3s linear" }} />
          <defs>
            <linearGradient id="focusGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#b9afcf" />
              <stop offset="100%" stopColor="#9fb2d3" />
            </linearGradient>
          </defs>
        </svg>
        <span className="absolute inset-0 grid place-content-center text-center">
          <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight" aria-live="off">{mm}:{ss}</span>
          <span className={`text-[10px] uppercase tracking-[0.14em] ${running ? "text-z-pink" : justDone ? "text-z-green" : "text-muted"}`}>{status}</span>
        </span>
        <span className="absolute inset-0 rounded-full ring-0 ring-violet/40 transition group-hover:ring-4" aria-hidden="true" />
      </button>

      <div className="mt-3 flex items-center justify-center gap-1.5">
        <button type="button" onClick={toggle}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-fg px-3 text-[12px] font-medium text-ink-950 transition hover:bg-fg/90">
          {running ? <><Pause className="size-3.5" aria-hidden="true" />{t("pause")}</> : <><Play className="size-3.5 fill-current" aria-hidden="true" />{remaining < total ? t("resume") : t("start")}</>}
        </button>
        <button type="button" onClick={() => { reset(); setJustDone(false); }} aria-label={t("reset")}
          className="grid size-8 place-items-center rounded-full border border-line-strong text-muted transition hover:text-fg">
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 flex justify-center gap-1" role="group" aria-label={t("length")}>
        {PRESETS.map((m) => (
          <button key={m} type="button" aria-pressed={preset === m}
            onClick={() => { setPreset(m); reset(m); setJustDone(false); }}
            className={`min-h-11 whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-[11px] transition sm:min-h-0 sm:px-2 ${preset === m ? "bg-violet/20 text-violet-3" : "text-subtle hover:text-fg-2"}`}>
            {u("m", { n: m })}
          </button>
        ))}
      </div>

      <p className="mt-2 truncate text-center text-[11px] text-muted" title={customLabel ?? label}>
        {justDone ? <span className="inline-flex items-center gap-1 text-z-green"><CheckCircle2 className="size-3" aria-hidden="true" />{t("complete")}</span> : customLabel ?? label}
      </p>
    </div>
  );
}
