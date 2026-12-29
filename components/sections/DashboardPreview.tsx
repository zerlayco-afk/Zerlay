"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays, CheckCircle2, ChartNoAxesColumn, Circle, Flame, LayoutDashboard, ListTodo,
  Sparkles, Timer, Clock3, ArrowUpRight, Plus, X, PartyPopper, RotateCcw
} from "lucide-react";
import { useTranslations } from "next-intl";
import { LogoMark } from "@/components/ui/Logo";
import { FocusTimer } from "./FocusTimer";

type Prio = "high" | "med" | "low";
type Task = { id: number; title: string; tag: string; min: number; done: boolean; p: Prio; deferred?: boolean };

type T = (key: string, values?: Record<string, string | number>) => string;
const FLASHCARDS = 4; // the task the demo assistant suggests moving to tomorrow

const initialTasks = (t: T): Task[] => [
  { id: 1, title: t("t1"), tag: t("g1"), min: 30, done: true, p: "med" },
  { id: 2, title: t("t2"), tag: t("g2"), min: 25, done: true, p: "high" },
  { id: 3, title: t("t3"), tag: t("g3"), min: 40, done: false, p: "high" },
  { id: FLASHCARDS, title: t("t4"), tag: t("g4"), min: 15, done: false, p: "low" },
  { id: 5, title: t("t5"), tag: t("g5"), min: 10, done: false, p: "med" },
];

const deadlines = [
  { key: "1", tone: "text-z-pink bg-z-pink/10" },
  { key: "2", tone: "text-z-orange bg-z-orange/10" },
  { key: "3", tone: "text-z-blue bg-z-blue/10" },
];

const pastWeek = [0.55, 0.8, 0.4]; // Mon–Wed (sample); today is Thursday
const prio: Record<Prio, string> = { high: "bg-z-pink", med: "bg-z-orange", low: "bg-z-blue" };
const prioKey: Record<Prio, string> = { high: "pHigh", med: "pMed", low: "pLow" };

type Area = "tasks" | "progress" | "ai" | "focus" | "deadlines";
const sidebar: { icon: typeof LayoutDashboard; label: string; area: Area | null }[] = [
  { icon: LayoutDashboard, label: "nToday", area: null },
  { icon: ListTodo, label: "nTasks", area: "tasks" },
  { icon: CalendarDays, label: "nPlanner", area: "deadlines" },
  { icon: Timer, label: "nFocus", area: "focus" },
  { icon: ChartNoAxesColumn, label: "nProgress", area: "progress" },
  { icon: Sparkles, label: "nAssistant", area: "ai" },
];

/** Compact duration in the page language: "1h 05m", "1 ч 05 мин", "1 saat 05 dəq". */
function fmtMin(m: number, u: T) {
  if (m <= 0) return u("m", { n: 0 });
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? u("hm", { h, m: String(r).padStart(2, "0") }) : u("m", { n: r });
}

/** "Write report 30m" -> { title: "Write report", min: 30 }. Also "30 мин", "1 ч", "30 dəq", "1 saat". */
function parseTask(input: string) {
  const m = input.match(/\s*(\d{1,3})\s*(m|min|mins|minutes|h|hr|hrs|hours|мин|минут|минуты|ч|час|часа|часов|dəq|dəqiqə|saat)\.?\s*$/i);
  if (!m) return { title: input.trim(), min: 25 };
  const n = parseInt(m[1], 10);
  const min = /^(h|ч|saat)/i.test(m[2]) ? n * 60 : n;
  return { title: input.slice(0, m.index).trim(), min: Math.min(Math.max(min, 5), 240) };
}

export function DashboardPreview() {
  const t = useTranslations("land.dash");
  const u = useTranslations("land.u");
  const stageRef = useRef<HTMLDivElement>(null);
  const dashRef = useRef<HTMLDivElement>(null);
  const [tasks, setTasks] = useState<Task[]>(() => initialTasks(t));
  const [draft, setDraft] = useState("");
  const [sessions, setSessions] = useState(2);
  const [focusMin, setFocusMin] = useState(55);
  const [area, setArea] = useState<Area | null>(null);
  const [activeNav, setActiveNav] = useState("nToday");
  const [aiState, setAiState] = useState<"ask" | "updated" | "kept">("ask");
  const nextId = useRef(100);
  const flashTimer = useRef<number | undefined>(undefined);

  // Untilt the dashboard as it scrolls into view
  useEffect(() => {
    const stage = stageRef.current;
    const dash = dashRef.current;
    if (!stage || !dash) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dash.style.setProperty("--tilt", "0");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = stage.getBoundingClientRect();
      const vh = window.innerHeight;
      const t = Math.min(Math.max((r.top - vh * 0.2) / (vh * 0.65), 0), 1);
      dash.style.setProperty("--tilt", t.toFixed(3));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const today = tasks.filter((x) => !x.deferred);
  const total = today.reduce((a, x) => a + x.min, 0);
  const doneMin = today.reduce((a, x) => a + (x.done ? x.min : 0), 0);
  const doneCount = today.filter((x) => x.done).length;
  const pct = total ? Math.round((doneMin / total) * 100) : 0;
  const allDone = today.length > 0 && doneCount === today.length;
  const nextTask = today.find((x) => !x.done);
  const R = 2 * Math.PI * 40;

  const toggle = (id: number) => setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  const remove = (id: number) => setTasks((ts) => ts.filter((x) => x.id !== id));

  function add(e: FormEvent) {
    e.preventDefault();
    const { title, min } = parseTask(draft);
    if (!title) return;
    setTasks((ts) => [...ts, { id: nextId.current++, title: title.slice(0, 60), tag: t("added"), min, done: false, p: "med" }]);
    setDraft("");
  }

  function flash(a: Area | null, label: string) {
    setActiveNav(label);
    setArea(a);
    window.clearTimeout(flashTimer.current);
    if (a) flashTimer.current = window.setTimeout(() => setArea(null), 1800);
  }

  function updatePlan() {
    setTasks((ts) => {
      const fc = ts.find((x) => x.id === FLASHCARDS);
      if (!fc) return ts;
      return [...ts.filter((x) => x !== fc), { ...fc, deferred: true, tag: t("tomorrowTag") }];
    });
    setAiState("updated");
  }
  function undoPlan() {
    setTasks((ts) => ts.map((x) => (x.deferred ? { ...x, deferred: false, tag: t("g4") } : x)));
    setAiState("ask");
  }

  const onFocusComplete = useCallback((m: number) => {
    setSessions((s) => s + 1);
    setFocusMin((f) => f + m);
  }, []);

  // Everything here lives in this browser tab only; reset brings back the starting example.
  function resetDemo() {
    setTasks(initialTasks(t)); setDraft(""); setSessions(2); setFocusMin(55); setArea(null); setActiveNav("nToday"); setAiState("ask");
  }

  const ring = (a: Area) =>
    area === a ? "ring-2 ring-violet/60 shadow-[0_0_40px_-8px_rgba(159,178,211,0.6)]" : "ring-0";

  return (
    <div ref={stageRef} className="dash-stage relative" id="dashboard">
      <div aria-hidden="true" className="absolute inset-x-[8%] top-[10%] h-[70%] rounded-full bg-violet/25 blur-[100px]" />
      <div ref={dashRef} className="dash-3d relative">
        <div
          aria-label={t("region")}
          role="region"
          className="overflow-hidden rounded-[22px] border border-line-strong bg-ink-900/95 shadow-[0_50px_120px_-40px_rgba(0,0,0,0.9),0_0_0_1px_rgba(0,0,0,0.6)]"
        >
          {/* chrome */}
          <div className="flex h-11 items-center gap-3 border-b border-line bg-ink-950/80 px-4">
            <span className="flex gap-1.5" aria-hidden="true">
              <i className="size-2.5 rounded-full bg-fg/12" /><i className="size-2.5 rounded-full bg-fg/12" /><i className="size-2.5 rounded-full bg-fg/12" />
            </span>
            <span className="flex-1 truncate text-center text-xs text-muted">{t("chrome")}</span>
            <span className="hidden rounded-full border border-line-strong px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted sm:inline">{t("badge")}</span>
            <button type="button" onClick={resetDemo} data-testid="dash-reset" aria-label={t("resetLabel")}
              className="inline-flex h-11 items-center gap-1 rounded-full border border-line-strong px-3 text-[11px] sm:h-7 sm:px-2.5 text-fg-2 transition hover:border-violet/50 hover:text-fg">
              <RotateCcw className="size-3" aria-hidden="true" /> {t("reset")}
            </button>
          </div>

          <div className="flex">
            {/* sidebar */}
            <nav aria-label={t("areas")} className="hidden w-52 shrink-0 flex-col gap-1 border-r border-line bg-ink-950/50 p-3 lg:flex">
              <div className="mb-3 flex items-center gap-2 px-2 pt-1">
                <LogoMark size={26} />
                <span className="text-xs font-semibold tracking-[0.2em]">ZERLAY</span>
              </div>
              {sidebar.map(({ icon: Icon, label, area: a }) => (
                <button key={label} type="button" onClick={() => flash(a, label)} aria-pressed={activeNav === label}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition ${activeNav === label ? "bg-fg/[0.07] text-fg" : "text-muted hover:bg-fg/[0.04] hover:text-fg"}`}>
                  <Icon className="size-4" strokeWidth={1.8} aria-hidden="true" /> {t(label)}
                </button>
              ))}
              <div className="mt-auto rounded-xl border border-line bg-gradient-to-b from-z-orange/10 to-transparent p-3">
                <div className="flex items-center gap-2 text-[13px] font-medium"><Flame className="size-4 text-z-orange" aria-hidden="true" /> {allDone ? t("streak7") : t("streak6")}</div>
                <div className="mt-2 flex gap-1" aria-hidden="true">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i < (allDone ? 7 : 6) ? "bg-z-orange" : "bg-fg/10"}`} />
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted">{allDone ? t("counts") : t("keep")}</p>
              </div>
            </nav>

            {/* main */}
            <div className="min-w-0 flex-1 p-3 sm:p-5">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-xs text-muted">{t("day")}</p>
                  <p className="text-lg font-semibold tracking-tight sm:text-xl">{t("hello")}</p>
                </div>
                {allDone ? (
                  <span className="inline-flex animate-bubble items-center gap-1.5 rounded-full bg-z-green/15 px-3 py-1 text-xs text-z-green">
                    <PartyPopper className="size-3.5" aria-hidden="true" /> {t("allDone")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-violet/15 px-3 py-1 text-xs text-violet-3">
                    <Sparkles className="size-3.5" aria-hidden="true" /> {t("next", { task: nextTask?.title ?? t("addTask") })}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                {/* Today's tasks */}
                <section aria-labelledby="dash-tasks" className={`rounded-2xl border border-line bg-ink-850 p-4 transition md:col-span-7 ${ring("tasks")}`}>
                  <header className="mb-3 flex items-center justify-between">
                    <h2 id="dash-tasks" className="text-sm font-semibold">{t("tasksH")}</h2>
                    <span className="text-xs tabular-nums text-muted" aria-live="polite">{t("count", { done: doneCount, total: today.length })}</span>
                  </header>
                  <ul className="space-y-1">
                    {tasks.map((task) => (
                      <li key={task.id} className={`group flex animate-bubble items-center gap-1 rounded-xl transition-colors ${task.deferred ? "opacity-50" : "hover:bg-fg/[0.03]"} ${!task.done && !task.deferred && task.id === nextTask?.id ? "bg-violet/10 ring-1 ring-violet/30" : ""}`}>
                        <button type="button" onClick={() => !task.deferred && toggle(task.id)} disabled={task.deferred} aria-pressed={task.done}
                          aria-label={t("taskLabel", { task: task.title, min: task.min, prio: t(prioKey[task.p]), state: task.done ? t("completed") : t("notCompleted") })}
                          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 text-left disabled:cursor-default">
                          {task.done
                            ? <CheckCircle2 className="size-[18px] shrink-0 text-z-green transition-transform duration-300 group-active:scale-90" aria-hidden="true" />
                            : <Circle className="size-[18px] shrink-0 text-fg/25 transition group-hover:text-z-green" aria-hidden="true" />}
                          <span className={`min-w-0 flex-1 truncate text-[13px] transition-colors ${task.done ? "text-muted line-through decoration-fg/25" : "text-fg"}`}>{task.title}</span>
                          <span className="hidden text-[11px] text-muted sm:inline">{task.tag}</span>
                          <span className={`size-1.5 shrink-0 rounded-full ${prio[task.p]}`} aria-hidden="true" />
                          <span className="min-w-9 shrink-0 whitespace-nowrap text-right font-mono text-[11px] tabular-nums text-muted">{u("m", { n: task.min })}</span>
                        </button>
                        <button type="button" onClick={() => remove(task.id)} aria-label={t("remove", { task: task.title })}
                          className="relative mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-subtle before:absolute before:-inset-1.5 before:content-[''] opacity-100 transition hover:bg-fg/[0.06] hover:text-fg sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100">
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <form onSubmit={add} className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-line-strong px-2.5 py-1.5 focus-within:border-violet/50">
                    <Plus className="size-4 shrink-0 text-muted" aria-hidden="true" />
                    <label htmlFor="dash-new-task" className="sr-only">{t("addLabel")}</label>
                    <input id="dash-new-task" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={70}
                      placeholder={t("addPh")}
                      className="h-11 min-w-0 flex-1 bg-transparent sm:h-7 text-[13px] text-fg placeholder:text-subtle focus:outline-none" />
                    <button type="submit" disabled={!draft.trim()}
                      className="h-11 shrink-0 rounded-lg bg-fg px-3.5 sm:h-7 sm:px-2.5 text-[12px] font-medium text-ink-950 transition disabled:opacity-30">{t("add")}</button>
                  </form>
                </section>

                {/* Daily progress */}
                <section aria-labelledby="dash-progress" className={`rounded-2xl border border-line bg-ink-850 p-4 transition md:col-span-5 ${ring("progress")}`}>
                  <header className="mb-3 flex items-center justify-between">
                    <h2 id="dash-progress" className="text-sm font-semibold">{t("progressH")}</h2>
                    <span className="inline-flex items-center gap-0.5 text-xs text-z-green">{t("doneN", { n: doneCount })} <ArrowUpRight className="size-3" aria-hidden="true" /></span>
                  </header>
                  <div className="flex items-center gap-4">
                    <div className="relative size-20 shrink-0" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("todayProgress")}>
                      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
                        <circle cx="50" cy="50" r="40" fill="none" className="stroke-fg/10" strokeWidth="10" />
                        <circle cx="50" cy="50" r="40" fill="none" stroke="#4ade80" strokeWidth="10" strokeLinecap="round"
                          strokeDasharray={R} strokeDashoffset={R * (1 - pct / 100)} style={{ transition: "stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)" }} />
                      </svg>
                      <span className="absolute inset-0 grid place-items-center text-base font-semibold tabular-nums">{pct}%</span>
                    </div>
                    <dl className="grid flex-1 gap-1.5 text-xs">
                      <div className="flex justify-between"><dt className="text-muted">{t("focusTime")}</dt><dd className="font-medium tabular-nums">{fmtMin(focusMin, u)}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted">{t("sessions")}</dt><dd className="font-medium tabular-nums">{sessions}</dd></div>
                      <div className="flex justify-between"><dt className="text-muted">{t("left")}</dt><dd className="font-medium tabular-nums">{fmtMin(total - doneMin, u)}</dd></div>
                    </dl>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fg/[0.07]" aria-hidden="true">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet to-z-green" style={{ width: `${pct}%`, transition: "width .7s cubic-bezier(.2,.8,.2,1)" }} />
                  </div>
                  <div className="mt-3 flex h-12 items-end gap-1.5" aria-hidden="true">
                    {[...pastWeek, Math.max(pct / 100, 0.06), 0, 0, 0].map((v, i) => (
                      <span key={i} className={`flex-1 rounded-md ${i === 3 ? "bg-violet" : i > 3 ? "bg-fg/[0.04]" : "bg-fg/10"}`}
                        style={{ height: `${Math.max(v, 0.06) * 100}%`, transition: "height .7s cubic-bezier(.2,.8,.2,1)" }} />
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[9.5px] text-subtle" aria-hidden="true">
                    {t("week").split(",").map((d, i) => <span key={i} className={`flex-1 text-center ${i === 3 ? "text-violet-3" : ""}`}>{d}</span>)}
                  </div>
                </section>

                {/* AI assistant */}
                <section aria-labelledby="dash-ai" className={`hidden rounded-2xl border border-violet/25 bg-gradient-to-b from-violet/[0.09] to-ink-850 p-4 transition sm:block md:col-span-5 ${ring("ai")}`}>
                  <header className="mb-3 flex items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-lg bg-gradient-to-br from-violet-2 to-violet-deep">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/z-logo.svg" alt="" className="size-3" />
                    </span>
                    <h2 id="dash-ai" className="text-sm font-semibold">ZERLAY AI</h2>
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-subtle">{t("aiDemo")}</span>
                  </header>
                  <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-violet px-3 py-2 text-[12.5px] text-on-accent">{t("aiAsk")}</p>
                  <p className="mt-2 max-w-[92%] rounded-2xl rounded-tl-md border border-line bg-ink-800 px-3 py-2 text-[12.5px] text-fg-2" aria-live="polite">
                    {aiState === "ask" && t("aiSuggest")}
                    {aiState === "updated" && t("aiUpdated")}
                    {aiState === "kept" && t("aiKept")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {aiState === "ask" ? (
                      <>
                        <button type="button" onClick={updatePlan} className="rounded-full bg-fg px-2.5 py-1 text-[11px] font-medium text-ink-950 transition hover:bg-fg/90">{t("update")}</button>
                        <button type="button" onClick={() => setAiState("kept")} className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] text-fg-2 transition hover:border-violet/50">{t("keepAs")}</button>
                      </>
                    ) : (
                      <button type="button" onClick={aiState === "updated" ? undoPlan : () => setAiState("ask")} className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] text-fg-2 transition hover:border-violet/50">
                        {aiState === "updated" ? t("undo") : t("changeMind")}
                      </button>
                    )}
                  </div>
                </section>

                {/* Focus */}
                <section aria-labelledby="dash-focus" id="dashboard-focus" className={`rounded-2xl border border-line bg-ink-850 p-4 transition md:col-span-3 ${ring("focus")}`}>
                  <header className="mb-2 flex items-center justify-between">
                    <h2 id="dash-focus" className="text-sm font-semibold">{t("focusH")}</h2>
                    <Timer className="size-3.5 text-muted" aria-hidden="true" />
                  </header>
                  <FocusTimer label={nextTask ? `${nextTask.tag} · ${nextTask.title}` : t("pick")} onComplete={onFocusComplete} />
                </section>

                {/* Deadlines */}
                <section aria-labelledby="dash-deadlines" className={`hidden rounded-2xl border border-line bg-ink-850 p-4 transition sm:block md:col-span-4 ${ring("deadlines")}`}>
                  <header className="mb-3 flex items-center justify-between">
                    <h2 id="dash-deadlines" className="text-sm font-semibold">{t("deadlinesH")}</h2>
                    <Clock3 className="size-3.5 text-muted" aria-hidden="true" />
                  </header>
                  <ul className="space-y-2">
                    {deadlines.map((d) => (
                      <li key={d.key} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                        <span className="truncate text-[12.5px]">{t(`d${d.key}`)}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${d.tone}`}>{t(`w${d.key}`)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
              <p className="mt-3 text-center text-[11px] text-subtle">{t("try")}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
