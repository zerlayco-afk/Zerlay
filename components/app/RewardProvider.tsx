"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, Sparkles, X, Trophy, Timer } from "lucide-react";
import { Icon } from "./Icon";

export type RewardPayload = {
  xp: number;
  items: { label: string; xp: number }[];
  levelUp: { level: number; name: string } | null;
  achievements: { id: string; name: string; icon: string; xp: number }[];
  challengesCompleted: string[];
  capped: boolean;
  focusNeeded?: { targetMin: number; requiredMin: number; spentMin: number };
  focusComplete?: FocusDone;
};

export type FocusDone = {
  minutes: number; plannedMinutes: number; finished: boolean; xp: number; capped: boolean; task: string | null;
  level: number; levelName: string; nextName: string | null; toNext: number; progressBefore: number; progressAfter: number;
};

type Toast = { id: number; tone: "success" | "error" | "info" | "xp" | "achievement"; title: string; body?: string; icon?: string };

const Ctx = createContext<{
  reward: (r: RewardPayload | null | undefined) => void;
  toast: (tone: Toast["tone"], title: string, body?: string) => void;
} | null>(null);

export function useFeedback() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFeedback must be used inside RewardProvider");
  return c;
}

export function RewardProvider({ children, confetti }: { children: ReactNode; confetti?: boolean }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [float, setFloat] = useState<{ id: number; xp: number } | null>(null);
  const [level, setLevel] = useState<{ level: number; name: string } | null>(null);
  const [done, setDone] = useState<(FocusDone & { levelUp: { level: number; name: string } | null }) | null>(null);
  const id = useRef(1);

  const dismiss = useCallback((tid: number) => setToasts((t) => t.filter((x) => x.id !== tid)), []);
  const toast = useCallback((tone: Toast["tone"], title: string, body?: string, icon?: string) => {
    const tid = id.current++;
    setToasts((t) => [...t.slice(-3), { id: tid, tone, title, body, icon }]);
    window.setTimeout(() => dismiss(tid), tone === "error" ? 6000 : 4200);
  }, [dismiss]);

  const reward = useCallback((r: RewardPayload | null | undefined) => {
    if (!r) return;
    const fc = r.focusComplete;
    const celebrate = !!fc && fc.finished;
    if (celebrate) setDone({ ...fc!, levelUp: r.levelUp });
    if (r.xp > 0) {
      if (!celebrate) setFloat({ id: id.current++, xp: r.xp });
      const extras = r.items.filter((i) => !i.label.startsWith("Achievement") && !i.label.startsWith("Focus session"));
      for (const e of extras) toast("xp", `+${e.xp} XP · ${e.label}`);
    }
    if (fc && !fc.finished && fc.minutes > 0) toast("info", `Session ended early · ${fc.minutes} min logged`, "XP is only earned when the timer finishes.");
    if (r.focusNeeded) toast("success", "Task completed", `XP comes from finished focus sessions. This task counts toward goals and achievements after ${r.focusNeeded.requiredMin} min of focus on it (${r.focusNeeded.spentMin} so far).`);
    for (const a of r.achievements) toast("achievement", `Achievement unlocked: ${a.name}`, a.xp ? `+${a.xp} XP` : undefined, a.icon);
    for (const c of r.challengesCompleted) toast("success", `Challenge complete: ${c}`, "Claim your reward on the Challenges page.");
    if (r.levelUp && !celebrate) window.setTimeout(() => setLevel(r.levelUp), 600);
  }, [toast]);

  useEffect(() => {
    if (!float) return;
    const t = window.setTimeout(() => setFloat(null), 1600);
    return () => window.clearTimeout(t);
  }, [float]);

  return (
    <Ctx.Provider value={{ reward, toast: (tone, title, body) => toast(tone, title, body) }}>
      {children}

      {/* XP float */}
      {float ? (
        <div key={float.id} aria-live="polite" className="pointer-events-none fixed left-1/2 top-20 z-[80] -translate-x-1/2 animate-[xp-float_1.6s_ease-out_forwards] rounded-full bg-gradient-to-b from-violet-2 to-violet-deep px-4 py-1.5 text-[15px] font-semibold text-white shadow-[0_10px_30px_-8px_var(--color-violet)]">
          +{float.xp} XP
        </div>
      ) : null}

      {/* Toasts */}
      <div className="pointer-events-none fixed inset-x-3 bottom-20 z-[80] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:items-end" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm animate-[pop-in_.3s_ease-out] items-start gap-3 rounded-xl border border-line-strong bg-ink-900 px-4 py-3 shadow-2xl">
            <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${t.tone === "error" ? "bg-z-pink/15 text-z-pink" : t.tone === "achievement" ? "bg-yellow-400/15 text-yellow-500" : t.tone === "xp" ? "bg-violet/15 text-violet-3" : t.tone === "info" ? "bg-z-blue/15 text-z-blue" : "bg-z-green/15 text-z-green"}`}>
              {t.tone === "error" ? <AlertCircle className="size-4" /> : t.tone === "achievement" ? <Icon name={t.icon ?? "Trophy"} className="size-4" /> : t.tone === "xp" ? <Sparkles className="size-4" /> : <CheckCircle2 className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium text-fg">{t.title}</p>
              {t.body ? <p className="mt-0.5 text-[12.5px] text-muted">{t.body}</p> : null}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-subtle hover:text-fg"><X className="size-4" /></button>
          </div>
        ))}
      </div>

      {done ? <FocusCelebration d={done} confetti={confetti !== false} onClose={() => setDone(null)} /> : null}

      {/* Level-up celebration */}
      {level ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="lvl-title" onClick={() => setLevel(null)}>
          {confetti !== false ? <Confetti /> : null}
          <div className="relative w-full max-w-sm animate-[pop-in_.45s_ease-out] rounded-3xl border border-line-strong bg-ink-900 p-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-gradient-to-b from-violet-2 to-violet-deep text-3xl font-bold text-white shadow-[0_20px_50px_-10px_var(--color-violet)]">{level.level}</div>
            <p className="mt-5 text-[12px] font-medium uppercase tracking-[0.18em] text-violet-3">Level up</p>
            <h2 id="lvl-title" className="mt-1 text-2xl font-semibold">{level.name}</h2>
            <p className="mt-2 text-[14px] text-muted">Real progress, one task at a time.</p>
            <button type="button" autoFocus onClick={() => setLevel(null)} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-fg px-6 text-sm font-medium text-ink-950"><Trophy className="size-4" />Keep going</button>
          </div>
        </div>
      ) : null}
    </Ctx.Provider>
  );
}

/** Counts from 0 to `to` once, for the XP number in the celebration. */
function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

function FocusCelebration({ d, confetti, onClose }: { d: FocusDone & { levelUp: { level: number; name: string } | null }; confetti: boolean; onClose: () => void }) {
  const shown = useCountUp(d.xp);
  const [bar, setBar] = useState(d.progressBefore);
  useEffect(() => { const t = window.setTimeout(() => setBar(d.progressAfter), 350); return () => window.clearTimeout(t); }, [d.progressAfter]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="focus-done-title" onClick={onClose}>
      {confetti && d.xp > 0 ? <Confetti /> : null}
      <div className="relative w-full max-w-sm animate-[pop-in_.45s_ease-out] rounded-3xl border border-line-strong bg-ink-900 p-7 text-center shadow-2xl sm:p-8" onClick={(e) => e.stopPropagation()}>
        <div className="relative mx-auto grid size-20 place-items-center">
          <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-z-green/20 [animation-iteration-count:2] motion-reduce:hidden" />
          <span className="relative grid size-20 place-items-center rounded-full bg-gradient-to-b from-z-green to-z-green/60 text-ink-950 shadow-[0_20px_50px_-12px_var(--color-z-green)]"><Timer className="size-9" aria-hidden="true" /></span>
        </div>
        <h2 id="focus-done-title" className="mt-5 text-xl font-semibold">Focus session completed! <span aria-hidden="true">🎉</span></h2>
        <p className="mt-1.5 text-[14px] text-muted">You focused for {d.plannedMinutes} {d.plannedMinutes === 1 ? "minute" : "minutes"}{d.task ? <> on <span className="text-fg">{d.task}</span></> : null}.</p>
        {d.xp > 0 ? (
          <p className="mt-4 text-4xl font-semibold tabular-nums text-violet-3" aria-live="polite">+{shown} XP <span className="text-[15px] font-medium text-muted">earned!</span></p>
        ) : (
          <p className="mt-4 text-[13.5px] text-muted">{d.capped ? "You’ve reached today’s limit of rewarded sessions. The time still counts toward your stats." : "Sessions of 10 minutes or more earn XP."}</p>
        )}
        {d.levelUp ? <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet/15 px-3 py-1 text-[12.5px] font-medium text-violet-3"><Trophy className="size-3.5" aria-hidden="true" />Level up: {d.levelUp.level} · {d.levelUp.name}</p> : null}
        <div className="mt-5 text-left">
          <div className="flex justify-between text-[12px] text-muted"><span>Level {d.level} · {d.levelName}</span><span>{d.nextName ? `${d.toNext.toLocaleString()} XP to ${d.nextName}` : "Top level"}</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fg/[0.08]" role="progressbar" aria-label="Progress to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(d.progressAfter * 100)}>
            <div className="h-full rounded-full bg-gradient-to-r from-violet-2 to-violet-3 transition-[width] duration-1000 ease-out" style={{ width: `${Math.round(bar * 100)}%` }} />
          </div>
        </div>
        <button type="button" autoFocus onClick={onClose} className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-fg px-6 text-sm font-medium text-ink-950 outline-none focus-visible:ring-2 focus-visible:ring-violet focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900">Continue</button>
      </div>
    </div>
  );
}

export function Confetti() {
  const colors = ["#8b5cf6", "#4ade80", "#f472b6", "#60a5fa", "#fb923c", "#facc15"];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: 60 }).map((_, i) => (
        <span key={i} className="absolute top-0 block h-3 w-1.5 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animation: `confetti-fall ${2.2 + (i % 7) * 0.25}s ${(i % 10) * 0.08}s ease-in forwards` }} />
      ))}
    </div>
  );
}
