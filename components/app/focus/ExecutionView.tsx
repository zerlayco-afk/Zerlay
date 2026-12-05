"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowLeft, Check, CheckCircle2, Sparkles, Clock3, Plus, Wand2, Lock } from "lucide-react";
import { Button, Modal, Input, ProgressBar } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { addSubtask, setTaskDone } from "@/lib/actions/tasks";
import { suggestNextStep } from "@/lib/actions/coach";
import { FocusRunner, type FocusTier } from "./FocusRunner";
import type { FocusSession } from "@/lib/actions/focus";

type Prefs = { focus: number; short: number; long: number; sound?: boolean };

export function ExecutionView({ task, subtasks, session, prefs, adaptive, focusGoal, tiers }: {
  task: { id: string; title: string; description: string; status: string; estimate_min: number | null; time_spent_sec: number; due_date: string | null };
  subtasks: { id: string; title: string; status: string }[]; session: FocusSession | null; prefs: Prefs; adaptive: boolean;
  focusGoal: { targetMin: number; requiredSec: number; verified: boolean; fromAi: boolean }; tiers: FocusTier[];
}) {
  const [subs, setSubs] = useState(subtasks);
  const [confirm, setConfirm] = useState(false);
  const [newStep, setNewStep] = useState("");
  const [hint, setHint] = useState<{ step: string; minutes: number; why: string; source: string } | null>(null);
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const { reward, toast } = useFeedback();
  const router = useRouter();
  const spentMin = Math.round(task.time_spent_sec / 60);
  const behind = task.estimate_min ? spentMin > task.estimate_min : false;
  const doneCount = subs.filter((s) => s.status === "completed").length;
  const pct = subs.length ? (doneCount / subs.length) * 100 : task.status === "completed" ? 100 : 0;
  const next = subs.find((s) => s.status !== "completed");

  const complete = () => start(async () => {
    const r = await setTaskDone(task.id, true);
    setConfirm(false);
    if (!r.ok) { toast("error", r.error); return; }
    reward(r.data);
    router.push("/app");
  });
  const toggleSub = (id: string) => {
    const s = subs.find((x) => x.id === id)!;
    const nextDone = s.status !== "completed";
    setSubs((x) => x.map((y) => (y.id === id ? { ...y, status: nextDone ? "completed" : "pending" } : y)));
    start(async () => { const r = await setTaskDone(id, nextDone); if (!r.ok) toast("error", r.error); });
  };
  const addStep = (title: string, e?: FormEvent) => {
    e?.preventDefault();
    const t = title.trim();
    if (!t) return;
    start(async () => {
      const r = await addSubtask(task.id, t);
      if (!r.ok) { toast("error", r.error); return; }
      setSubs((x) => [...x, { id: r.data.id, title: t, status: "pending" }]);
      setNewStep(""); setHint(null);
    });
  };
  const ask = async () => {
    setAsking(true);
    const r = await suggestNextStep(task.id);
    setAsking(false);
    if (!r.ok) { toast("error", r.error); return; }
    setHint({ ...r.data.next, source: r.data.source });
  };
  const coachPrompt = encodeURIComponent(`I'm working on "${task.title}". I've spent ${spentMin} minutes${task.estimate_min ? ` against an estimate of ${task.estimate_min}` : ""} and I'm falling behind. Please adjust my plan for the rest of today.`);

  return (
    <div className="calm mx-auto max-w-3xl">
      <Link href="/app/tasks" className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-4" />Leave execution mode</Link>

      <div className="mt-6 text-center">
        <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-violet-3">Objective</p>
        <h1 className="mx-auto mt-2 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">{task.title}</h1>
        {task.description ? <p className="mx-auto mt-3 max-w-xl whitespace-pre-line text-[15px] text-muted">{task.description}</p> : null}
        <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5" />{spentMin} min spent{task.estimate_min ? ` · estimate ${task.estimate_min} min` : ""}</span>
          {subs.length ? <><span aria-hidden="true">·</span><span>{doneCount} of {subs.length} steps done</span></> : null}
        </p>
        <ProgressBar value={pct} className="mx-auto mt-3 max-w-md" tone={pct === 100 ? "green" : "violet"} label="Task progress" />
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-ink-900 p-5" aria-labelledby="xp-goal">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p id="xp-goal" className="text-[13.5px] font-medium">Earn XP by focusing</p>
          <p className="text-[12.5px] text-muted">XP is paid when a focus timer finishes. Completing the task doesn’t pay XP.</p>
        </div>
        <ul className="mt-3 grid grid-cols-5 gap-1.5" aria-label="XP per session length">
          {tiers.map((t) => <li key={t.min} className="flex flex-col items-center rounded-lg border border-line py-1.5 text-[11.5px] tabular-nums leading-tight text-muted sm:text-[12px]">{t.min} min<span className="text-[13px] font-semibold text-violet-3">+{t.xp} XP</span></li>)}
        </ul>
        <div className="mt-4 border-t border-line pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[12.5px]">
            <span className="text-muted">Focus on this task</span>
            <span className="tabular-nums text-muted">{focusGoal.verified || task.time_spent_sec >= focusGoal.requiredSec ? `${spentMin} min` : `${spentMin} of ${Math.ceil(focusGoal.requiredSec / 60)} min`}</span>
          </div>
          {focusGoal.requiredSec > 0 ? <ProgressBar value={focusGoal.verified ? 100 : Math.min(100, (task.time_spent_sec / focusGoal.requiredSec) * 100)} className="mt-1.5" tone={focusGoal.verified || task.time_spent_sec >= focusGoal.requiredSec ? "green" : "violet"} label="Focus time on this task" /> : null}
          <p className="mt-1.5 text-[12.5px] text-muted">
            {!focusGoal.requiredSec ? "No focus minimum is set: completing this task counts toward your goals, bonuses and achievements."
              : focusGoal.verified || task.time_spent_sec >= focusGoal.requiredSec
              ? "Enough focus logged: this task counts toward your goals, bonuses and achievements."
              : `Counts toward goals, bonuses and achievements after ${Math.ceil(focusGoal.requiredSec / 60)} focused minutes (80% of its ${focusGoal.targetMin}-minute ${focusGoal.fromAi ? "AI estimate" : "target"}).`}
          </p>
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-violet/30 bg-violet/[0.06] p-5" aria-labelledby="next-step">
        <p id="next-step" className="text-[12px] font-medium uppercase tracking-[0.14em] text-violet-3">Your next step</p>
        {next ? (
          <div className="mt-2 flex items-center gap-3">
            <button type="button" onClick={() => toggleSub(next.id)} aria-label={`Mark “${next.title}” done`} className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-fg/30 hover:border-z-green" />
            <p className="text-[17px] font-medium">{next.title}</p>
          </div>
        ) : hint ? null : <p className="mt-2 text-[15px] text-fg-2">{subs.length ? "All steps done. Finish up and complete the task." : "No steps yet. Ask for the next small action, or add your own below."}</p>}
        {hint ? (
          <div className="mt-3 rounded-xl border border-line bg-ink-900 p-4">
            <p className="text-[16px] font-medium">{hint.step} <span className="text-[13px] font-normal text-muted">· about {hint.minutes} min</span></p>
            <p className="mt-1 text-[13px] text-muted">{hint.why}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => addStep(hint.step)} loading={pending}><Plus className="size-3.5" />Add as a step</Button>
              <Button size="sm" variant="ghost" onClick={() => setHint(null)}>Dismiss</Button>
            </div>
            <p className="mt-2 text-[11px] text-subtle">{hint.source === "ai" ? "Suggested by ZERLAY AI" : "From your task’s steps (AI not configured)"}</p>
          </div>
        ) : null}
        <Button size="sm" variant="secondary" className="mt-4" onClick={ask} loading={asking}><Wand2 className="size-3.5" />{next ? "Too big? Get a smaller first step" : "Ask AI for the next small step"}</Button>
      </section>

      <div className="mt-6 rounded-3xl border border-line bg-ink-900 px-5 py-6 sm:px-8">
        <FocusRunner initial={session} prefs={prefs} fixedTask={{ id: task.id, title: task.title }} large tiers={tiers} />
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-ink-900 p-5" aria-labelledby="steps">
        <h2 id="steps" className="mb-3 text-[14px] font-semibold">All steps</h2>
        {subs.length ? (
          <ul className="space-y-1.5">
            {subs.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => toggleSub(s.id)} aria-pressed={s.status === "completed"} className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-fg/[0.04] ${s.id === next?.id ? "bg-violet/[0.06]" : ""}`}>
                  <span className={`grid size-5 place-items-center rounded-full border-2 ${s.status === "completed" ? "border-z-green bg-z-green text-ink-950" : "border-fg/25"}`}>{s.status === "completed" ? <Check className="size-3" strokeWidth={3} /> : null}</span>
                  <span className={`text-[14px] ${s.status === "completed" ? "text-muted line-through" : ""}`}>{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-muted">Break the task into small steps you can tick off.</p>}
        <form onSubmit={(e) => addStep(newStep, e)} className="mt-3 flex gap-2">
          <Input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a step" aria-label="New step" maxLength={160} />
          <Button type="submit" variant="secondary" disabled={!newStep.trim()} loading={pending}>Add</Button>
        </form>
      </section>

      <div className="mt-6 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-center">
        <Button size="lg" onClick={() => setConfirm(true)} disabled={task.status === "completed"}><CheckCircle2 className="size-4" />{task.status === "completed" ? "Completed" : "Complete task"}</Button>
        {adaptive ? (
          <Link href={`/app/coach?q=${coachPrompt}`} className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl border px-5 text-[15px] ${behind ? "border-z-orange/50 bg-z-orange/10 text-z-orange" : "border-line-strong text-fg-2 hover:bg-fg/[0.05]"}`}>
            <Sparkles className="size-4" />{behind ? "Behind schedule? Adjust my plan" : "Adjust my plan with the coach"}
          </Link>
        ) : (
          <Link href="/pricing" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong px-5 text-[14px] text-muted hover:text-fg" title="Adaptive replanning is part of Gold">
            <Lock className="size-4" />Adaptive replanning (Gold)
          </Link>
        )}
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Complete this task?">
        <p className="text-[14px] text-muted">Mark “{task.title}” as done. Only confirm if it’s really finished. You can reopen it later. Completing a task doesn’t pay XP: XP comes from finished focus sessions.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(false)}>Not yet</Button><Button onClick={complete} loading={pending}>Yes, it’s done</Button></div>
      </Modal>
    </div>
  );
}
