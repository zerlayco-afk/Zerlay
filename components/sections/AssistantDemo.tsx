"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Clock3, Info, RotateCcw, SendHorizontal, Sparkles, Play, SlidersHorizontal, Moon } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useLocale, useTranslations } from "next-intl";
import { planFor, refit, fmt, type Plan, type PlanTask, type PlanLang } from "@/lib/planner";
import { scrollToId } from "@/lib/scroll";
import { FOCUS_EVENT, type FocusStartDetail } from "./FocusTimer";

type Msg = {
  id: number;
  from: "user" | "ai";
  text: ReactNode;
  time: string;
  plan?: Plan;
  actions?: boolean;
  suggest?: boolean;
};

type T = (key: string, values?: Record<string, string | number>) => string;

/** The scripted opening conversation, in the page language. */
function makeScript(t: T, lang: PlanLang) {
  const initialPlan = planFor(t("prompt"), lang);
  const script: Omit<Msg, "id">[] = [
    { from: "user", time: "17:52", text: t("prompt") },
    { from: "ai", time: "17:52", text: t("m1") },
    { from: "ai", time: "17:53", text: t("m2"), plan: initialPlan },
    { from: "ai", time: "17:53", text: initialPlan.outro, actions: true },
  ];
  return { initialPlan, script, suggestions: [t("sg1"), t("sg2"), t("sg3"), t("sg4")] };
}
// delays before each scripted message (typing shown before AI messages)
const scriptDelays = [300, 1300, 1400, 1400];

const prioTone = { High: "text-z-pink bg-z-pink/10", Medium: "text-z-orange bg-z-orange/10", Low: "text-z-blue bg-z-blue/10" } as const;

function now() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
const todayMin = (t: PlanTask) => t.steps.filter((s) => !s.later).reduce((a, s) => a + s.min, 0);

function Avatar({ size = "sm" }: { size?: "sm" | "lg" }) {
  const s = size === "lg" ? "size-10 rounded-[13px]" : "size-7 rounded-[9px]";
  return (
    <span className={`grid shrink-0 place-items-center bg-gradient-to-br from-violet-2 to-violet-deep shadow-[0_6px_18px_-6px_rgba(159,178,211,0.8),inset_0_1px_0_rgba(255,255,255,0.25)] ${s}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/z-logo.svg" alt="" className={size === "lg" ? "size-[18px]" : "size-3.5"} />
    </span>
  );
}

function PlanCards({ plan }: { plan: Plan }) {
  const t = useTranslations("land.demo");
  const u = useTranslations("land.u");
  const lang = useLocale() as PlanLang;
  return (
    <ol className="mt-3 grid grid-cols-1 gap-2">
      {plan.tasks.map((task, i) => (
        <li key={i} className="animate-bubble rounded-xl border border-line bg-ink-850 p-3" style={{ animationDelay: `${150 + i * 160}ms` }}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-md bg-violet/15 font-mono text-[10.5px] text-violet-3">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-fg">{task.title}</span>
            <span className={`hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium sm:inline-flex ${prioTone[task.prio]}`}><span className="size-1.5 rounded-full bg-current" />{t(`prio.${task.prio}`)}</span>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted"><Clock3 className="size-3" aria-hidden="true" />{fmt(todayMin(task), lang)}</span>
          </div>
          <ul className="mt-2 space-y-1 pl-7 max-sm:pl-0">
            {task.steps.map((s, j) => (
              <li key={j} className={`flex items-baseline gap-2 text-[12.5px] ${s.later ? "text-subtle" : "text-fg-2"}`}>
                <span className={`mt-1.5 size-1 shrink-0 rounded-full ${s.later ? "bg-subtle" : "bg-violet-2"}`} aria-hidden="true" />
                <span className={`min-w-0 flex-1 ${s.later ? "line-through decoration-fg/20" : ""}`}>{s.text}</span>
                <span className="shrink-0 font-mono text-[10.5px]">{s.later ? <span className="inline-flex items-center gap-1"><Moon className="size-2.5" aria-hidden="true" />{t("tomorrow")}</span> : u("m", { n: s.min })}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function AssistantDemo() {
  const t = useTranslations("land.demo");
  const lang = useLocale() as PlanLang;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { initialPlan, script, suggestions: SUGGESTIONS } = useMemo(() => makeScript(t, lang), [lang]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState<boolean[]>([]);
  const [input, setInput] = useState("");
  const timers = useRef<number[]>([]);
  const threadRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const scriptDone = useRef(false);
  const idRef = useRef(1);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  const push = (m: Omit<Msg, "id">) => setMsgs((ms) => [...ms, { ...m, id: idRef.current++ }]);
  const showPlan = (p: Plan | null) => { setPlan(p); setDone(p ? p.tasks.map(() => false) : []); };

  const finishScript = useCallback(() => {
    clear();
    setTyping(false);
    setMsgs(script.map((m, i) => ({ ...m, id: i + 1 })));
    idRef.current = script.length + 1;
    showPlan(initialPlan);
    scriptDone.current = true;
  }, [script, initialPlan]);

  const play = useCallback(() => {
    clear();
    setMsgs([]); setTyping(false); setBusy(false); showPlan(null); scriptDone.current = false; idRef.current = 1;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { finishScript(); return; }
    let at = 0;
    script.forEach((m, i) => {
      at += scriptDelays[i];
      if (m.from === "ai") later(() => setTyping(true), at - 900);
      later(() => {
        setTyping(false);
        push(m);
        if (m.plan) later(() => showPlan(m.plan!), 400);
        if (i === script.length - 1) scriptDone.current = true;
      }, at);
    });
  }, [finishScript, script]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started.current) { started.current = true; play(); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); clear(); };
  }, [play]);

  // Keep the newest message visible inside the thread
  useEffect(() => {
    const th = threadRef.current;
    if (!th) return;
    if (th.scrollHeight > th.clientHeight + 4) th.scrollTo({ top: th.scrollHeight, behavior: "smooth" });
  }, [msgs, typing]);

  function send(text: string) {
    const q = text.trim().slice(0, 300);
    if (!q || busy) return;
    started.current = true;
    if (!scriptDone.current) finishScript();
    setInput("");
    setBusy(true);
    push({ from: "user", time: now(), text: q });

    const fresh = planFor(q, lang);
    const adjusted = !fresh.tasks.length ? refit(plan ?? initialPlan, q, lang) : null;
    const result = adjusted ?? fresh;

    later(() => setTyping(true), 350);
    later(() => {
      setTyping(false);
      if (!result.tasks.length) {
        push({ from: "ai", time: now(), text: result.intro, suggest: true });
        setBusy(false);
        return;
      }
      push({ from: "ai", time: now(), text: result.intro, plan: result });
      later(() => showPlan(result), 500);
      later(() => setTyping(true), 500 + result.tasks.length * 160 + 300);
      later(() => {
        setTyping(false);
        push({ from: "ai", time: now(), text: result.outro, actions: true });
        setBusy(false);
      }, 500 + result.tasks.length * 160 + 1300);
    }, 1300);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function startFirstStep() {
    const task = plan?.tasks[0];
    const s = task?.steps.find((x) => !x.later);
    if (!task || !s) return;
    const minutes = s.min >= 20 ? 25 : s.min >= 10 ? 15 : 5;
    window.dispatchEvent(new CustomEvent<FocusStartDetail>(FOCUS_EVENT, { detail: { label: `${task.title} · ${s.text}`, minutes } }));
    scrollToId("dashboard-focus");
  }

  function adjust() {
    setInput(SUGGESTIONS[3]);
    inputRef.current?.focus();
  }

  const totalToday = plan ? plan.tasks.reduce((a, x) => a + todayMin(x), 0) : 0;
  const doneMin = plan ? plan.tasks.reduce((a, x, i) => a + (done[i] ? todayMin(x) : 0), 0) : 0;
  const pct = totalToday ? Math.round((doneMin / totalToday) * 100) : 0;

  // schedule slots from 18:00 with 5-minute breaks
  let clock = 18 * 60;
  const slots = plan?.tasks.map((x) => {
    const s = clock;
    clock += todayMin(x) + (todayMin(x) ? 5 : 0);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }) ?? [];

  return (
    <section id="demo" aria-labelledby="demo-title" className="relative py-24 sm:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 h-[600px] w-[1100px] max-w-full -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(159,178,211,0.16),transparent)]" />
      <Container className="relative">
        <SectionHeading
          id="demo-title"
          eyebrow={t("eyebrow")}
          title={t("title")}
          lead={t("lead")}
        />

        <p data-reveal className="mx-auto mt-8 flex max-w-2xl items-start gap-2.5 rounded-xl border border-z-orange/25 bg-z-orange/[0.06] px-4 py-3 text-[13.5px] text-fg-2">
          <Info className="mt-0.5 size-4 shrink-0 text-z-orange" aria-hidden="true" />
          <span><strong className="font-semibold text-z-orange">{t("noteB")}</strong> {t("note")}</span>
        </p>

        <div ref={rootRef} data-reveal
          className="mt-10 overflow-hidden rounded-[22px] border border-line-strong bg-ink-900 shadow-[0_40px_120px_-30px_rgba(159,178,211,0.35),0_30px_60px_-30px_rgba(0,0,0,0.8)]">
          <div className="flex h-11 items-center gap-3 border-b border-line bg-ink-950/80 px-4">
            <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-fg/12" /><i className="size-2.5 rounded-full bg-fg/12" /><i className="size-2.5 rounded-full bg-fg/12" /></span>
            <span className="flex-1 truncate text-center text-xs text-muted">{t("chrome")}</span>
            <span className="rounded-full bg-z-orange px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-950">{t("badge")}</span>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_380px]">
            {/* Chat */}
            <div className="relative flex min-w-0 flex-col">
              <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-6">
                <Avatar size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold">ZERLAY AI</p>
                  <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted"><span className="size-1.5 shrink-0 rounded-full bg-z-orange" /><span className="truncate">{t("planner")}<span className="hidden sm:inline">{t("runs")}</span></span></p>
                </div>
                <button type="button" onClick={() => { started.current = true; play(); }}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-fg/[0.03] px-3 text-[13px] text-fg-2 transition hover:border-line-strong hover:bg-fg/[0.06]">
                  <RotateCcw className="size-3.5" aria-hidden="true" /> {t("replay")}
                </button>
              </div>

              <div ref={threadRef} aria-live="polite" aria-label={t("convo")}
                className="flex h-[460px] flex-col gap-5 overflow-y-auto overscroll-contain px-4 py-6 sm:h-[520px] sm:px-6 lg:h-[560px]">
                <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle pt-2">
                  <span className="h-px flex-1 bg-line" />{t("today")}<span className="h-px flex-1 bg-line" />
                </div>
                {msgs.map((m) =>
                  m.from === "user" ? (
                    <div key={m.id} className="flex animate-bubble flex-col items-end gap-1.5">
                      <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-gradient-to-br from-violet-2 to-violet px-4 py-3 text-[15px] leading-relaxed text-on-accent shadow-[0_12px_30px_-14px_rgba(159,178,211,0.9)] sm:max-w-[75%]">{m.text}</p>
                      <span className="px-1 text-[11px] text-subtle">{t("you", { time: m.time })}</span>
                    </div>
                  ) : (
                    <div key={m.id} className="flex animate-bubble gap-2.5">
                      <span className="max-sm:hidden"><Avatar /></span>
                      <div className={`flex min-w-0 flex-col gap-1.5 ${m.plan ? "flex-1 sm:max-w-[92%]" : "max-w-[88%] sm:max-w-[78%]"}`}>
                        <div className={`rounded-[20px] rounded-tl-md border px-4 py-3 text-[15px] leading-relaxed text-fg-2 ${m.actions ? "border-violet/30 bg-gradient-to-b from-violet/[0.1] to-violet/[0.03]" : "border-line bg-ink-800"}`}>
                          <p>{m.text}</p>
                          {m.plan ? <PlanCards plan={m.plan} /> : null}
                        </div>
                        {m.actions ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button type="button" onClick={startFirstStep} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-b from-violet-2 to-violet px-3.5 text-[13px] font-medium text-on-accent transition hover:brightness-110">
                              <Play className="size-3 fill-current" aria-hidden="true" />{t("startStep")}
                            </button>
                            <button type="button" onClick={adjust} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[13px] text-fg-2 transition hover:border-violet/50">
                              <SlidersHorizontal className="size-3.5" aria-hidden="true" />{t("adjust")}
                            </button>
                          </div>
                        ) : null}
                        {m.suggest ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {SUGGESTIONS.slice(0, 3).map((s) => (
                              <button key={s} type="button" onClick={() => send(s)} className="h-8 rounded-full border border-violet/30 bg-violet/10 px-3.5 text-[13px] text-violet-3 transition hover:bg-violet/20">{s}</button>
                            ))}
                          </div>
                        ) : null}
                        <span className="px-1 text-[11px] text-subtle">{t("ai", { time: m.time })}</span>
                      </div>
                    </div>
                  ),
                )}
                {typing ? (
                  <div className="flex animate-bubble gap-2.5" role="status" aria-label={t("typing")}>
                    <Avatar />
                    <span className="inline-flex gap-1 rounded-[20px] rounded-tl-md border border-line bg-ink-800 px-4 py-3.5">
                      {[0, 1, 2].map((d) => <i key={d} className="size-1.5 animate-blink rounded-full bg-violet-2" style={{ animationDelay: `${d * 0.15}s` }} />)}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Composer */}
              <div className="border-t border-line px-4 pb-4 pt-3 sm:px-6">
                <div className="mb-2.5 flex gap-2 overflow-x-auto pb-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] [scrollbar-width:none]" role="group" aria-label={t("examples")}>
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} disabled={busy}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-fg/[0.03] px-3 text-[12.5px] text-fg-2 transition hover:border-violet/50 hover:text-fg disabled:opacity-40">
                      <Sparkles className="size-3 text-violet-3" aria-hidden="true" />{s}
                    </button>
                  ))}
                </div>
                <form onSubmit={onSubmit} className="flex gap-2.5">
                  <label htmlFor="demo-input" className="sr-only">{t("inputLabel")}</label>
                  <input ref={inputRef} id="demo-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} autoComplete="off"
                    placeholder={t("placeholder")}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-fg/[0.03] px-3.5 text-[14px] text-fg placeholder:text-subtle focus:border-violet/60 focus:outline-none focus:ring-4 focus:ring-violet/15" />
                  <button type="submit" disabled={!input.trim() || busy} aria-label={t("send")}
                    className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-violet-2 to-violet text-on-accent transition hover:brightness-110 disabled:from-violet/25 disabled:to-violet/25 disabled:text-on-accent/40">
                    <SendHorizontal className="size-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </div>

            {/* Plan panel */}
            <div role="region" aria-label={t("panel")} className="border-t border-line bg-ink-950/50 p-4 sm:p-6 lg:border-l lg:border-t-0">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold">{t("tonight")}</p>
                  <p className="text-xs text-muted">{plan ? t("summary", { n: plan.tasks.length, time: fmt(totalToday, lang) }) : t("waitingFor")}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${plan ? "border-violet/30 bg-violet/10 text-violet-3" : "border-line text-subtle"}`}>
                  {plan ? t("generated") : t("waiting")}
                </span>
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-fg/[0.07]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("progress")}>
                <div className="h-full rounded-full bg-z-green transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-right font-mono text-[11px] text-muted">{t("pctDone", { pct })}</p>

              {plan ? (
                <ol className="mt-3 space-y-2.5" key={plan.intro}>
                  {plan.tasks.map((task, i) => {
                    const first = task.steps.find((s) => !s.later);
                    return (
                      <li key={i} className={`animate-bubble rounded-2xl border p-3.5 transition-colors duration-300 ${done[i] ? "border-z-green/25 bg-z-green/[0.05]" : "border-line bg-ink-850"}`}
                        style={{ animationDelay: `${i * 140}ms` }}>
                        <div className="flex items-start gap-3">
                          <button type="button" aria-pressed={!!done[i]} aria-label={t("mark", { task: task.title })}
                            onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
                            className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition ${done[i] ? "border-z-green bg-z-green text-ink-950" : "border-fg/25 hover:border-z-green"}`}>
                            {done[i] ? <Check className="size-3" strokeWidth={3} aria-hidden="true" /> : null}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className={`truncate text-[14px] font-medium ${done[i] ? "text-muted line-through decoration-fg/30" : "text-fg"}`}>
                                <span className="mr-1.5 font-mono text-[11px] text-violet-3">{i + 1}</span>{task.title}
                              </p>
                              <span className="shrink-0 font-mono text-[11px] text-subtle">{todayMin(task) ? slots[i] : t("later")}</span>
                            </div>
                            <p className="mt-0.5 text-[13px] text-muted">{first ? first.text : t("moved")}</p>
                            <div className="mt-2.5 flex items-center gap-2">
                              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${prioTone[task.prio]}`}><span className="size-1.5 rounded-full bg-current" />{t(`prio.${task.prio}`)}</span>
                              <span className="inline-flex items-center gap-1 text-[12px] text-fg-2"><Clock3 className="size-3.5 text-muted" aria-hidden="true" />{fmt(todayMin(task), lang)}</span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-line-strong p-5 text-center text-[13px] text-muted">
                  {t("empty")}
                </div>
              )}
              {plan ? <p className="mt-4 text-[12.5px] text-muted">{t("breaks")}</p> : null}
            </div>
          </div>
        </div>
        <p className="mt-4 text-center text-[12.5px] text-subtle">{t("footnote")}</p>
      </Container>
    </section>
  );
}
