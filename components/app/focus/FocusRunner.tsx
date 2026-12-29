"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Play, Pause, X, CheckCircle2, Coffee, RotateCcw, Zap, Shield, ShieldCheck, Settings2, Maximize2, Minimize2 } from "lucide-react";
import { Button, Select } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { abandonFocus, completeFocus, focusPing, pauseFocus, resumeFocus, startFocus, type FocusSession } from "@/lib/actions/focus";

export type FocusTier = { min: number; xp: number };
/** XP a finished session of this length pays (the longest tier it reaches). Display only: the server decides. */
export const tierXp = (tiers: FocusTier[], minutes: number) => tiers.reduce((x, t) => (minutes >= t.min ? t.xp : x), 0);

type Prefs = { focus: number; short: number; long: number; sound?: boolean };

/* Soft two-tone chime generated with Web Audio (no audio files). The context is created on a
   user click (starting a session) so browsers allow it to play later. */
let audioCtx: AudioContext | null = null;
function unlockAudio() {
  try { audioCtx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); void audioCtx.resume(); } catch { audioCtx = null; }
}
function chime() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [660, 880].forEach((f, i) => {
    const o = audioCtx!.createOscillator(); const g = audioCtx!.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0 + i * 0.25); g.gain.linearRampToValueAtTime(0.18, t0 + i * 0.25 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.25 + 0.9);
    o.connect(g).connect(audioCtx!.destination); o.start(t0 + i * 0.25); o.stop(t0 + i * 0.25 + 1);
  });
}

export function useClock(session: FocusSession | null) {
  const offset = useRef(0);
  const [, tick] = useState(0);
  const [mounted, setMounted] = useState(false);
  // Until mounted, use the server's timestamp so the first render matches the server HTML;
  // afterwards the device clock is corrected by the measured offset (a wrong device clock doesn't matter).
  useEffect(() => { if (session) offset.current = Date.parse(session.server_now) - Date.now(); setMounted(true); }, [session]);
  useEffect(() => {
    if (!session || session.status !== "running") return;
    const i = window.setInterval(() => tick((t) => t + 1), 500);
    return () => window.clearInterval(i);
  }, [session]);
  if (!session) return { elapsed: 0, remaining: 0 };
  const now = mounted ? Date.now() + offset.current : Date.parse(session.server_now);
  const pausedNow = session.paused_at ? Math.max(0, (now - Date.parse(session.paused_at)) / 1000) : 0;
  const elapsed = Math.max(0, (now - Date.parse(session.started_at)) / 1000 - session.paused_sec - pausedNow);
  return { elapsed, remaining: session.planned_sec - elapsed };
}

/** A system notification when a session ends while ZERLAY is in the background (only if the user allowed it). */
export function notifyDone(title: string, body: string) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    new Notification(title, { body, icon: "/z-logo.svg", tag: "zerlay-focus" });
  } catch { /* some browsers only allow notifications from a service worker */ }
}

export const fmtClock = (s: number) => {
  const a = Math.max(0, Math.ceil(s));
  const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), sec = a % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

/** Tells the Focus Shield extension (if installed) to sync now, so blocking starts and ends without delay. */
const shieldSync = () => { try { window.dispatchEvent(new Event("zerlay:focus-changed")); } catch { /* old browser */ } };

export function FocusRunner({ initial, prefs, tasks, fixedTask, large, tiers, shield, suggestMin = null, prefsDialog = false }: {
  initial: FocusSession | null; prefs: Prefs; suggestMin?: number | null; tasks?: { id: string; title: string }[]; fixedTask?: { id: string; title: string };
  large?: boolean; tiers: FocusTier[]; shield?: { enabled: boolean; count: number };
  /** The page also renders <FocusPrefs>, so the round settings button can open it. */
  prefsDialog?: boolean;
}) {
  const [session, setSession] = useState<FocusSession | null>(initial);
  const [minutes, setMinutes] = useState(Math.min(240, suggestMin ?? prefs.focus));
  const [taskId, setTaskId] = useState<string>(fixedTask?.id ?? "");
  const [useShield, setUseShield] = useState(!!shield?.enabled && (shield?.count ?? 0) > 0);
  useEffect(() => setUseShield(!!shield?.enabled && (shield?.count ?? 0) > 0), [shield?.enabled, shield?.count]);
  const [pending, start] = useTransition();
  const { toast, reward } = useFeedback();
  const t = useTranslations("focus");
  const router = useRouter();
  const { elapsed, remaining } = useClock(session);
  const notified = useRef(false);
  const over = !!session && remaining <= 0;

  useEffect(() => { notified.current = false; }, [session?.id]);
  useEffect(() => {
    if (session && prefs.sound) unlockAudio();
    if (over && !notified.current && session?.status === "running") {
      notified.current = true;
      document.title = `${session.kind === "break" ? t("docBreakOver") : t("docTimesUp")} · ZERLAY`;
      try { navigator.vibrate?.(200); } catch {}
      notifyDone(session.kind === "break" ? t("docBreakOver") : t("notifyTitle"), session.kind === "break" ? "" : t("notifyBody"));
      if (prefs.sound) chime();
    }
    if (!over) document.title = session ? `${fmtClock(remaining)} · ${session.kind === "break" ? t("s.break") : t("s.focus")} · ZERLAY` : `${t("title")} | ZERLAY`;
  }, [over, remaining, session]);
  useEffect(() => () => { document.title = "ZERLAY"; }, []);
  // Anti-idle: tell the server once a minute that this tab is open and visible. A hidden tab sends
  // nothing, so a session left running in the background pays only for the active minutes.
  useEffect(() => {
    if (!session || session.kind !== "focus" || session.status !== "running") return;
    const id = session.id;
    const ping = () => { if (document.visibilityState === "visible") void focusPing(id).catch(() => {}); };
    ping();
    const h = window.setInterval(ping, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") ping(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(h); document.removeEventListener("visibilitychange", onVis); };
  }, [session?.id, session?.status, session?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const call = useCallback((fn: () => Promise<{ ok: true; data: FocusSession | null } | { ok: false; error: string }>) => start(async () => {
    const r = await fn();
    if (!r.ok) { toast("error", r.error); return; }
    setSession(r.data);
    shieldSync();
  }), [toast]);

  const begin = (kind: "focus" | "break", mins: number) => { if (prefs.sound) unlockAudio(); return call(() => startFocus({ minutes: mins, kind, taskId: kind === "focus" ? (taskId || null) : null, shield: kind === "focus" && useShield })); };
  const retry = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(retry.current), []);
  const finish = useCallback((s: FocusSession | null, auto = false) => {
    if (!s) return;
    start(async () => {
      const r = await completeFocus(s.id, auto);
      if (r.ok && "notYet" in r.data) {
        // The server's clock says a few seconds are left: ask again then.
        retry.current = window.setTimeout(() => finish(s, true), (Math.max(1, r.data.notYet) + 0.5) * 1000);
        return;
      }
      setSession(null);
      shieldSync();
      if (!r.ok) { router.refresh(); return; } // already ended elsewhere (another tab, or the server settled it)
      if (s.kind === "focus" && "reward" in r.data) reward(r.data.reward);
      router.refresh();
    });
  }, [reward, router]);

  // The timer reached zero: complete the session automatically. The server checks the time itself,
  // so this also works after a refresh or when coming back to the page later.
  const auto = useRef<string | null>(null);
  useEffect(() => {
    if (over && session?.kind === "focus" && session.status === "running" && auto.current !== session.id) {
      auto.current = session.id;
      finish(session, true);
    }
  }, [over, session, finish]);

  const [mode, setMode] = useState<"focus" | "short" | "long">("focus");
  const idleMin = mode === "focus" ? minutes : mode === "short" ? prefs.short : prefs.long;
  const total = session?.planned_sec ?? idleMin * 60;
  const pct = session ? Math.min(1, elapsed / session.planned_sec) : 0;
  const isBreak = session?.kind === "break";
  const card = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === card.current && !!card.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    try {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void card.current?.requestFullscreen?.().catch(() => toast("error", t("fullscreenNo")));
    } catch { toast("error", t("fullscreenNo")); }
  };
  const round = "grid size-11 place-items-center rounded-full border border-fg/10 bg-fg/[0.06] text-fg-2 transition hover:bg-fg/[0.12] hover:text-fg disabled:opacity-40";
  const big = "inline-flex h-14 min-w-[180px] items-center justify-center gap-2 rounded-2xl px-8 text-[16px] font-semibold tracking-wide shadow-[0_10px_28px_-14px_rgba(20,26,36,0.45)] transition disabled:opacity-60";
  const light = `${big} bg-white text-[#2c4565] hover:bg-white`;
  const soft = `${big} border border-fg/15 bg-fg/[0.06] text-fg hover:bg-fg/[0.1]`;
  const status = t(`s.${!session ? (mode === "focus" ? "ready" : "breakReady") : over ? (isBreak ? "breakOver" : "timesUp") : session.status === "paused" ? "paused" : isBreak ? "break" : "focus"}`);

  return (
    <div className="calm flex w-full flex-col items-center">
      <div ref={card} data-testid="focus-card"
        className={`focus-glass relative flex w-full max-w-xl flex-col items-center overflow-hidden rounded-[30px] border border-fg/10 px-5 pb-6 pt-5 text-center shadow-[var(--card-shadow)] sm:px-8 sm:pb-8 ${full ? "justify-center !max-w-none !rounded-none" : ""}`}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-violet/25 blur-3xl" />
        {!session ? (
          <div role="group" aria-label={t("tab.label")} className="relative flex w-full max-w-sm gap-1 rounded-full bg-fg/[0.07] p-1" data-testid="focus-tabs">
            {(["focus", "short", "long"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                className={`min-h-10 flex-1 rounded-full px-2 text-[13px] font-medium transition ${mode === m ? "bg-ink-900 text-fg shadow-sm" : "text-fg-2 hover:text-fg"}`}>
                {t(`tab.${m}`)}
              </button>
            ))}
          </div>
        ) : null}

        <p className={`relative mt-7 font-display font-semibold leading-none tracking-[-0.03em] tabular-nums ${large || full ? "text-[5.5rem] sm:text-[8rem]" : "text-[4.75rem] sm:text-[6.5rem]"}`}
          role="timer" aria-live="off" suppressHydrationWarning>
          {session ? (over ? "00:00" : fmtClock(remaining)) : fmtClock(total)}
        </p>
        <p className={`relative mt-2 text-[12px] font-medium uppercase tracking-[0.18em] ${over ? "text-z-orange" : "text-fg-2"}`}>{status}</p>

        <div className="relative mt-7 flex w-full flex-wrap items-center justify-center gap-2.5">
          {!session ? (
            <button type="button" className={light} onClick={() => begin(mode === "focus" ? "focus" : "break", idleMin)} disabled={pending} data-testid="focus-start">
              <Play className="size-4 fill-current" aria-hidden="true" />{mode === "focus" ? t("start") : t("startBreak", { n: idleMin })}
            </button>
          ) : over ? null : (
            <>
              {session.status === "running"
                ? <button type="button" className={soft} onClick={() => call(() => pauseFocus(session.id))} disabled={pending}><Pause className="size-4" aria-hidden="true" />{t("pause")}</button>
                : <button type="button" className={light} onClick={() => call(() => resumeFocus(session.id))} disabled={pending}><Play className="size-4 fill-current" aria-hidden="true" />{t("resume")}</button>}
              <Button size="lg" variant="secondary" onClick={() => finish(session)} disabled={pending} title={isBreak ? t("endBreakTitle") : t("endEarlyTitle")}><CheckCircle2 className="size-4" />{isBreak ? t("endBreak") : t("endEarly")}</Button>
              <Button size="lg" variant="ghost" onClick={() => start(async () => { await abandonFocus(session.id); setSession(null); shieldSync(); router.refresh(); })} disabled={pending} title={t("cancelTitle")}><X className="size-4" />{t("cancel")}</Button>
            </>
          )}
        </div>

        <div className="relative mt-6 flex items-center justify-center gap-3">
          {!session ? (
            <>
              <button type="button" className={round} onClick={() => { setMode("focus"); setMinutes(Math.min(240, suggestMin ?? prefs.focus)); }} aria-label={t("reset")} title={t("reset")} data-testid="focus-reset"><RotateCcw className="size-[18px]" aria-hidden="true" /></button>
              {prefsDialog ? <button type="button" className={round} onClick={() => window.dispatchEvent(new Event("zerlay:focus-prefs"))} aria-label={t("prefsBtn")} title={t("prefsBtn")} data-testid="focus-settings"><Settings2 className="size-[18px]" aria-hidden="true" /></button> : null}
            </>
          ) : null}
          <button type="button" className={round} onClick={toggleFull} aria-label={full ? t("fullscreenExit") : t("fullscreen")} title={full ? t("fullscreenExit") : t("fullscreen")} aria-pressed={full} data-testid="focus-full">
            {full ? <Minimize2 className="size-[18px]" aria-hidden="true" /> : <Maximize2 className="size-[18px]" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div className="mt-3 h-1 w-full max-w-xl overflow-hidden rounded-full bg-fg/[0.08]" role="progressbar" aria-label={t("progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
        <div className={`h-full rounded-full ${isBreak ? "bg-z-green" : "bg-violet-2"}`} style={{ width: `${pct * 100}%`, transition: "width .5s linear" }} />
      </div>

      {!session ? (
        <div className="mt-5 w-full max-w-sm space-y-3">
          {mode === "focus" ? (
            <>
              {!fixedTask && tasks ? (
                <Select aria-label={t("taskPick")} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                  <option value="">{t("noTask")}</option>
                  {tasks.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                </Select>
              ) : null}
              <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label={t("length")}>
                {[suggestMin, prefs.focus, 25, 60].filter((v): v is number => !!v).filter((v, i, a) => a.indexOf(v) === i).map((m) => (
                  <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`h-9 rounded-full px-3.5 text-[13px] ${minutes === m ? "bg-violet/15 font-medium text-violet-3" : "text-muted hover:bg-fg/[0.05]"}`}>{t("min", { n: m })}</button>
                ))}
                <label className="flex items-center gap-1 text-[12px] text-muted">
                  <span className="sr-only">{t("custom")}</span>
                  <input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.min(240, Math.max(1, Number(e.target.value) || 1)))} className="h-9 w-16 rounded-full border border-line-strong bg-ink-850 px-2 text-center text-[13px] text-fg" />
                </label>
              </div>
              <p className="text-center text-[12.5px] text-muted" aria-live="polite">
                {tierXp(tiers, minutes) > 0
                  ? <><Zap className="mr-1 inline size-3.5 -translate-y-px text-violet-3" aria-hidden="true" /><span className="font-medium text-violet-3">{t("earnPre", { xp: tierXp(tiers, minutes) })}</span> {t("earnPost")}</>
                  : t("minEarn", { min: tiers[0]?.min ?? 10 })}
              </p>
              {shield ? (
                shield.count > 0 ? (
                  <div className="flex justify-center">
                    <button type="button" role="switch" aria-checked={useShield} onClick={() => setUseShield(!useShield)} data-testid="shield-switch"
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium ring-1 ${useShield ? "bg-violet/15 text-violet-3 ring-violet/35" : "text-muted ring-line-strong hover:bg-fg/[0.05]"}`}>
                      {useShield ? <ShieldCheck className="size-3.5" aria-hidden="true" /> : <Shield className="size-3.5" aria-hidden="true" />}
                      {t(useShield ? "shieldOn" : "shieldOff", { n: shield.count })}
                    </button>
                  </div>
                ) : <p className="text-center text-[12.5px]"><a href="/app/focus#shield-h" className="text-violet-3 hover:underline">{t("shieldSetup")}</a></p>
              ) : null}
            </>
          ) : <p className="text-center text-[12.5px] text-muted"><Coffee className="mr-1 inline size-3.5 -translate-y-px" aria-hidden="true" />{t("breakNote")}</p>}
        </div>
      ) : over ? (
        isBreak ? (
          <div className="mt-6 w-full max-w-md rounded-3xl border border-line-strong bg-ink-900 p-4 text-center">
            <p className="text-[14.5px] font-medium">{t("backQ")}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button onClick={() => finish(session)} variant="secondary" loading={pending}>{t("endBreak")}</Button>
              <Button onClick={() => start(async () => { await completeFocus(session.id); const r = await startFocus({ minutes: prefs.focus, kind: "focus", taskId: taskId || null, shield: useShield }); if (r.ok) { setSession(r.data); shieldSync(); } })}><Play className="size-4" />{t("next")}</Button>
            </div>
          </div>
        ) : (
          <p className="mt-6 text-[13.5px] text-muted" role="status">{t("saving")}</p>
        )
      ) : !isBreak ? (
        <p className="mt-4 w-full text-center text-[13px] text-muted">
          {session.task_title ? t.rich("focusingOn", { task: session.task_title, b: (c) => <span className="text-fg">{c}</span> }) : null}
          {tierXp(tiers, Math.floor(session.planned_sec / 60)) > 0 ? <><span className="text-violet-3">{t("earnPre", { xp: tierXp(tiers, Math.floor(session.planned_sec / 60)) })}</span> {t("earnPost")}</> : t("tooShort")}
        </p>
      ) : null}
      {session && !over && session.shield ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet/15 px-3 py-1 text-[12.5px] font-medium text-violet-3" data-testid="shield-active">
          <ShieldCheck className="size-3.5" aria-hidden="true" />{session.status === "paused" ? t("shieldPaused") : t("shieldRunning")}
        </p>
      ) : null}
      {session && !over && session.kind === "focus" ? <p className="mt-3 inline-flex items-center gap-1 text-[12px] text-subtle"><RotateCcw className="size-3" />{t("keepsRunning")}</p> : null}
    </div>
  );
}
