"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, X, Timer } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, Input, Alert } from "@/components/app/ui";
import { CHALLENGES, HOURS, PRIORITIES, ROLES, WEEKDAYS, type Onboarding } from "@/lib/onboarding";
import { saveOnboarding, skipOnboarding } from "@/lib/actions/onboarding";
import { createTask } from "@/lib/actions/tasks";

type State = Required<Pick<Onboarding, "goals" | "challenges" | "workDays" | "priorities">> & Omit<Onboarding, "goals" | "challenges" | "workDays" | "priorities"> & { focusMinutes: number; dailyGoal: number };

/** New users get a short path that ends in real work: goals, blockers, a first plan, a first focus session.
 *  The longer questions (schedule, priorities, preferences) stay in the edit flow from Settings. */
const NEW_STEPS = ["goals", "chal", "plan", "focus"] as const;
const EDIT_STEPS = ["goals", "chal", "sched", "prio", "pref"] as const;
type StepId = (typeof NEW_STEPS)[number] | (typeof EDIT_STEPS)[number];
const STEP_LABEL: Record<StepId, string> = { goals: "0", chal: "1", sched: "2", prio: "3", pref: "4", plan: "plan", focus: "focus" };

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-left text-[14px] transition ${on ? "border-violet/60 bg-violet/12 text-fg" : "border-line-strong text-fg-2 hover:border-violet/40"}`}>
      <span className={`grid size-4 shrink-0 place-items-center rounded-md border ${on ? "border-violet bg-violet text-on-accent" : "border-fg/25"}`}>{on ? <Check className="size-3" strokeWidth={3} /> : null}</span>
      {children}
    </button>
  );
}

export function OnboardingWizard({ name, initial, focusMinutes, dailyGoal, edit, today }: { name: string; initial: Onboarding; focusMinutes: number; dailyGoal: number; edit: boolean; today?: string }) {
  const t = useTranslations("onb");
  const [step, setStep] = useState(0);
  const STEPS: readonly StepId[] = edit ? EDIT_STEPS : NEW_STEPS;
  const id = STEPS[step];
  const [plan, setPlan] = useState<string[]>([]);
  const [planInput, setPlanInput] = useState("");
  const [firstTask, setFirstTask] = useState<string | null>(null);
  const [s, setS] = useState<State>({
    role: initial.role, goals: initial.goals ?? [], challenges: initial.challenges ?? [], workDays: initial.workDays ?? [1, 2, 3, 4, 5],
    dayStart: initial.dayStart ?? "09:00", dayEnd: initial.dayEnd ?? "17:00", preferredHours: initial.preferredHours, priorities: initial.priorities ?? [],
    planStyle: initial.planStyle ?? "light", focusMinutes, dailyGoal,
  });
  const [goal, setGoal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggle = <K extends "challenges" | "priorities" | "workDays">(k: K, v: State[K][number], max?: number) =>
    setS((x) => {
      const list = x[k] as unknown[];
      const has = list.includes(v);
      if (!has && max && list.length >= max) return x;
      return { ...x, [k]: has ? list.filter((y) => y !== v) : [...list, v] };
    });
  const addGoal = () => { const g = goal.trim(); if (g.length >= 2 && s.goals.length < 3) { setS({ ...s, goals: [...s.goals, g] }); setGoal(""); } };

  const finish = () => start(async () => {
    const goals = goal.trim().length >= 2 && s.goals.length < 3 ? [...s.goals, goal.trim()] : s.goals;
    const r = await saveOnboarding({ ...s, goals, role: s.role as never, preferredHours: s.preferredHours as never });
    if (!r.ok) { setError(r.error); return; }
    router.push(edit ? "/app/settings?saved=personalization" : "/app?welcome=1");
    router.refresh();
  });
  const suggestions = [
    ...s.goals.slice(0, 2).map((g) => t("fromGoal", { goal: g })),
    ...(s.role === "student" ? [t("sugg.homework"), t("sugg.review")] : [t("sugg.top3"), t("sugg.inbox")]),
  ].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
  const togglePlan = (x: string) => setPlan((p) => (p.includes(x) ? p.filter((y) => y !== x) : p.length < 3 ? [...p, x] : p));
  const addPlan = () => { const v = planInput.trim(); if (v.length >= 2 && plan.length < 3 && !plan.includes(v)) { setPlan([...plan, v]); setPlanInput(""); } };
  /** Saves the answers and creates the chosen tasks for today, then shows the first-focus step. */
  const savePlan = () => start(async () => {
    setError(null);
    const goals = goal.trim().length >= 2 && s.goals.length < 3 ? [...s.goals, goal.trim()] : s.goals;
    const r = await saveOnboarding({ ...s, goals, role: s.role as never, preferredHours: s.preferredHours as never });
    if (!r.ok) { setError(r.error); return; }
    let first: string | null = null;
    for (const title of plan) {
      const c = await createTask({ title, dueDate: today ?? null, estimateMin: 25 });
      if (!c.ok) { setError(c.error); return; }
      first ??= (c.data as { id: string } | null)?.id ?? null;
    }
    setFirstTask(first);
    setStep(step + 1);
  });
  const skip = () => start(async () => { await skipOnboarding(); router.push("/app?welcome=1"); router.refresh(); });

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-8">
        <p className="text-[13px] text-muted">{edit ? t("editTitle") : t("welcome", { name: name.split(" ")[0] })}</p>
        <ol className={`mt-4 grid gap-2 ${STEPS.length === 4 ? "grid-cols-4" : "grid-cols-5"}`} aria-label={t("progress")}>
          {STEPS.map((sid, i) => (
            <li key={sid} className="min-w-0">
              <div className={`h-1.5 rounded-full ${i <= step ? "bg-violet" : "bg-fg/10"}`} />
              <p className={`mt-1.5 truncate text-[11.5px] ${i === step ? "text-fg" : "text-subtle"}`} aria-current={i === step ? "step" : undefined}>{t(`steps.${STEP_LABEL[sid]}`)}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-3xl border border-line-strong bg-ink-900 p-6 sm:p-8">
        {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

        {id === "goals" ? (
          <section aria-labelledby="q-goals">
            <h1 id="q-goals" className="text-2xl font-semibold tracking-tight">{t("q1")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("q1Sub")}</p>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("iam")}</p>
            <div className="mt-2 flex flex-wrap gap-2">{ROLES.map((r) => <Chip key={r.id} on={s.role === r.id} onClick={() => setS({ ...s, role: s.role === r.id ? undefined : r.id })}>{t(`role.${r.id}`)}</Chip>)}</div>
            <label htmlFor="goal" className="mt-6 block text-[13px] font-medium text-fg-2">{t("goalsL")}</label>
            <div className="mt-2 flex gap-2">
              <Input id="goal" value={goal} onChange={(e) => setGoal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addGoal(); } }} placeholder={t("goalPh")} maxLength={120} disabled={s.goals.length >= 3} />
              <Button variant="secondary" onClick={addGoal} disabled={goal.trim().length < 2 || s.goals.length >= 3}><Plus className="size-4" />{t("add")}</Button>
            </div>
            <ul className="mt-3 space-y-2">
              {s.goals.map((g, i) => (
                <li key={i} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-[14px]">{g}
                  <button type="button" aria-label={t("removeGoal", { goal: g })} onClick={() => setS({ ...s, goals: s.goals.filter((_, j) => j !== i) })} className="text-subtle hover:text-z-pink"><X className="size-4" /></button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {id === "chal" ? (
          <section aria-labelledby="q-ch">
            <h1 id="q-ch" className="text-2xl font-semibold tracking-tight">{t("q2")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("q2Sub")}</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">{CHALLENGES.map((c) => <Chip key={c.id} on={s.challenges.includes(c.id)} onClick={() => toggle("challenges", c.id)}>{t(`chal.${c.id}`)}</Chip>)}</div>
          </section>
        ) : null}

        {id === "sched" ? (
          <section aria-labelledby="q-sch">
            <h1 id="q-sch" className="text-2xl font-semibold tracking-tight">{t("q3")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("q3Sub")}</p>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("days")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" aria-pressed={s.workDays.includes(i + 1)} onClick={() => toggle("workDays", i + 1)}
                  className={`h-11 w-14 rounded-xl border text-[13.5px] ${s.workDays.includes(i + 1) ? "border-violet/60 bg-violet/12 text-fg" : "border-line-strong text-muted"}`}>{t(`wd.${i + 1}`)}</button>
              ))}
            </div>
            <div className="mt-6 grid max-w-sm grid-cols-2 gap-3">
              <label className="text-[13px] font-medium text-fg-2">{t("starts")}<Input type="time" value={s.dayStart} onChange={(e) => setS({ ...s, dayStart: e.target.value })} className="mt-1.5" /></label>
              <label className="text-[13px] font-medium text-fg-2">{t("ends")}<Input type="time" value={s.dayEnd} onChange={(e) => setS({ ...s, dayEnd: e.target.value })} className="mt-1.5" /></label>
            </div>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("focusBest")}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {HOURS.map((h) => <Chip key={h.id} on={s.preferredHours === h.id} onClick={() => setS({ ...s, preferredHours: s.preferredHours === h.id ? undefined : h.id })}>{t(`hours.${h.id}`)} <span className="text-[12px] text-muted">{h.range}</span></Chip>)}
            </div>
          </section>
        ) : null}

        {id === "prio" ? (
          <section aria-labelledby="q-pr">
            <h1 id="q-pr" className="text-2xl font-semibold tracking-tight">{t("q4")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("q4Sub")}</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">{PRIORITIES.map((p) => <Chip key={p.id} on={s.priorities.includes(p.id)} onClick={() => toggle("priorities", p.id, 3)}>{t(`prio.${p.id}`)}</Chip>)}</div>
            <p className="mt-3 text-[12.5px] text-subtle">{t("selected", { n: s.priorities.length })}</p>
          </section>
        ) : null}

        {id === "pref" ? (
          <section aria-labelledby="q-pref">
            <h1 id="q-pref" className="text-2xl font-semibold tracking-tight">{t("q5")}</h1>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("focusLen")}</p>
            <div className="mt-2 flex flex-wrap gap-2">{[25, 50, 90].map((m) => <Chip key={m} on={s.focusMinutes === m} onClick={() => setS({ ...s, focusMinutes: m })}>{t("minutes", { n: m })}</Chip>)}</div>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("dailyGoal")}</p>
            <div className="mt-2 flex flex-wrap gap-2">{[1, 3, 5, 8].map((g) => <Chip key={g} on={s.dailyGoal === g} onClick={() => setS({ ...s, dailyGoal: g })}>{t("tasks", { n: g })}</Chip>)}</div>
            <p className="mt-6 text-[13px] font-medium text-fg-2">{t("planStyle")}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Chip on={s.planStyle === "light"} onClick={() => setS({ ...s, planStyle: "light" })}>{t("light")}</Chip>
              <Chip on={s.planStyle === "detailed"} onClick={() => setS({ ...s, planStyle: "detailed" })}>{t("detailed")}</Chip>
            </div>
          </section>
        ) : null}

        {id === "plan" ? (
          <section aria-labelledby="q-plan">
            <h1 id="q-plan" className="text-2xl font-semibold tracking-tight">{t("qPlan")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("qPlanSub")}</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2" data-testid="plan-suggestions">{suggestions.map((x) => <Chip key={x} on={plan.includes(x)} onClick={() => togglePlan(x)}>{x}</Chip>)}</div>
            <label htmlFor="plan-own" className="mt-6 block text-[13px] font-medium text-fg-2">{t("planOwn")}</label>
            <div className="mt-2 flex gap-2">
              <Input id="plan-own" value={planInput} onChange={(e) => setPlanInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPlan(); } }} placeholder={t("planPh")} maxLength={160} disabled={plan.length >= 3} />
              <Button variant="secondary" onClick={addPlan} disabled={planInput.trim().length < 2 || plan.length >= 3}><Plus className="size-4" />{t("add")}</Button>
            </div>
            {plan.length ? (
              <ol className="mt-4 space-y-2" aria-label={t("planList")} data-testid="plan-list">
                {plan.map((x, i) => (
                  <li key={x} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-[14px]">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-violet/15 text-[12px] font-semibold text-violet-3">{i + 1}</span>
                    <span className="min-w-0 flex-1">{x}</span>
                    <button type="button" aria-label={t("removeGoal", { goal: x })} onClick={() => setPlan(plan.filter((y) => y !== x))} className="grid size-8 place-items-center text-subtle hover:text-z-pink"><X className="size-4" /></button>
                  </li>
                ))}
              </ol>
            ) : null}
            <p className="mt-3 text-[12.5px] text-subtle">{t("planNote", { n: plan.length })}</p>
          </section>
        ) : null}

        {id === "focus" ? (
          <section aria-labelledby="q-focus" className="text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-violet/15 text-violet-3"><Timer className="size-8" aria-hidden="true" /></span>
            <h1 id="q-focus" className="mt-5 text-2xl font-semibold tracking-tight">{t("qFocus")}</h1>
            <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">{firstTask ? t("qFocusSub", { task: plan[0] }) : t("qFocusSubNone")}</p>
            <div className="mt-7 flex flex-col items-center gap-3">
              <Link href={firstTask ? `/app/focus?task=${firstTask}` : "/app/focus"} data-testid="first-focus"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-7 text-[15px] font-semibold text-on-accent shadow-[0_10px_30px_-12px_var(--color-violet)] transition hover:brightness-110">
                <Timer className="size-[18px]" aria-hidden="true" />{t("startFocus", { n: s.focusMinutes })}
              </Link>
              <Link href="/app?welcome=1" className="inline-flex h-11 items-center px-3 text-[13.5px] text-muted hover:text-fg">{t("later2")}</Link>
            </div>
          </section>
        ) : null}

        <div className={`mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 ${id === "focus" ? "hidden" : ""}`}>
          {step > 0 ? <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" />{t("back")}</Button> : (!edit ? <Button variant="ghost" onClick={skip} loading={pending}>{t("skip")}</Button> : <span />)}
          {id === "plan"
            ? <Button onClick={savePlan} loading={pending}>{plan.length ? t("createPlan") : t("next")}<ArrowRight className="size-4" /></Button>
            : step < STEPS.length - 1
            ? <Button onClick={() => setStep(step + 1)}>{t("next")}<ArrowRight className="size-4" /></Button>
            : <Button onClick={finish} loading={pending}>{edit ? t("save") : t("finish")}<Check className="size-4" /></Button>}
        </div>
      </div>
      <p className="mt-4 text-center text-[12.5px] text-subtle">{t("later")}</p>
    </div>
  );
}
