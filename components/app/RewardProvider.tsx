"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, Sparkles, X, Trophy } from "lucide-react";
import { Icon } from "./Icon";

export type RewardPayload = {
  xp: number;
  items: { label: string; xp: number }[];
  levelUp: { level: number; name: string } | null;
  achievements: { id: string; name: string; icon: string; xp: number }[];
  challengesCompleted: string[];
  capped: boolean;
  focusNeeded?: { targetMin: number; requiredMin: number; spentMin: number };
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
  const id = useRef(1);

  const dismiss = useCallback((tid: number) => setToasts((t) => t.filter((x) => x.id !== tid)), []);
  const toast = useCallback((tone: Toast["tone"], title: string, body?: string, icon?: string) => {
    const tid = id.current++;
    setToasts((t) => [...t.slice(-3), { id: tid, tone, title, body, icon }]);
    window.setTimeout(() => dismiss(tid), tone === "error" ? 6000 : 4200);
  }, [dismiss]);

  const reward = useCallback((r: RewardPayload | null | undefined) => {
    if (!r) return;
    if (r.xp > 0) {
      setFloat({ id: id.current++, xp: r.xp });
      const extras = r.items.filter((i) => !/^Task completed$/.test(i.label) && !i.label.startsWith("Achievement"));
      for (const e of extras) toast("xp", `+${e.xp} XP · ${e.label}`);
    }
    if (r.focusNeeded) toast("info", "Done, but no XP yet", `XP comes from focus: ${r.focusNeeded.spentMin} of ${r.focusNeeded.requiredMin} min on this task so far. Reopen it and focus in Execution Mode to earn it.`);
    if (r.capped && r.xp === 0) toast("info", "Daily task XP limit reached", "Tasks still count for streaks, goals and challenges.");
    for (const a of r.achievements) toast("achievement", `Achievement unlocked: ${a.name}`, a.xp ? `+${a.xp} XP` : undefined, a.icon);
    for (const c of r.challengesCompleted) toast("success", `Challenge complete: ${c}`, "Claim your reward on the Challenges page.");
    if (r.levelUp) window.setTimeout(() => setLevel(r.levelUp), 600);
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
