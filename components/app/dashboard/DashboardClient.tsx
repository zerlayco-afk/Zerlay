"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { SlidersHorizontal, ArrowRight, ListTodo, Sparkles, Timer } from "lucide-react";
import { Button, Modal, Toggle, Input } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { setHiddenWidgets } from "@/lib/actions/profile";
import { CompleteButton, QuickAdd, useDueLabel, type TaskLite } from "@/components/app/tasks/TaskParts";
import { useTranslations } from "next-intl";

/** Focus logged on the task; open tasks link to Execution Mode, where focus sessions earn XP. */
function TaskFocusHint({ task }: { task: TaskLite }) {
  const t = useTranslations("dash.c");
  const spent = Math.floor((task.time_spent_sec ?? 0) / 60);
  const need = task.focus_target_min ?? Math.ceil((task.focus_required_sec ?? 0) / 60);
  const enough = task.focus_verified || (task.time_spent_sec ?? 0) >= (task.focus_required_sec ?? 0);
  if (task.status === "completed") return spent ? <span className="shrink-0 text-[11px] text-subtle">{t("focused", { n: spent })}</span> : null;
  return (
    <a href={`/app/execute/${task.id}`} className={`shrink-0 rounded-md px-1.5 py-1 text-[11px] hover:bg-fg/[0.05] hover:text-fg ${enough ? "text-z-green" : "text-subtle"}`} title={t("focusTitle")}>
      {enough ? t("focused", { n: spent }) : <>{Math.min(spent, need)}/{need}m<span className="hidden sm:inline">{t("focusWord")}</span></>}
    </a>
  );
}

export function TodayWidget({ tasks, today, doneToday, leftToday }: { tasks: TaskLite[]; today: string; doneToday: number; leftToday: number }) {
  const t = useTranslations("dash.c");
  const dueLabel = useDueLabel();
  const pending = leftToday;
  const total = doneToday + leftToday;
  return (
    <div className="flex flex-1 flex-col gap-3">
      {tasks.length ? (
        <ul className="space-y-1.5">
          {tasks.map((t) => {
            const due = t.status === "pending" ? dueLabel(t.due_date, today) : null;
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-fg/[0.03]">
                <CompleteButton task={t} size={20} />
                <span className={`min-w-0 flex-1 break-words text-[14px] line-clamp-2 ${t.status === "completed" ? "text-muted line-through decoration-fg/25" : ""}`}>{t.title}</span>
                {due && !due.isToday ? <span className="shrink-0 text-[11.5px] text-z-pink">{due.text}</span> : null}
                <TaskFocusHint task={t} />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-5 text-[13.5px] text-muted"><ListTodo className="size-5 text-violet-3" />{t("emptyToday")}</div>
      )}
      <QuickAdd defaultDue={today} placeholder={t("addToday")} />
      {total <= 6 && pending < 5 ? (
        // On wide screens the card matches the column next to it; when the day is light, offer real next moves instead of empty space.
        <div className="hidden space-y-2 border-t border-line pt-3 lg:block">
          <p className="text-[12px] text-muted">{t("lightDay")}</p>
          <a href={`/app/coach?q=${encodeURIComponent(t("planDayPrompt"))}`} className="group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition hover:border-violet/40">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet/10"><Sparkles className="size-4 text-violet-3" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 text-[13px]"><span className="block font-medium text-fg">{t("planRest")}</span><span className="text-muted">{t("planRestSub")}</span></span>
            <ArrowRight className="size-3.5 shrink-0 text-subtle transition group-hover:text-fg" aria-hidden="true" />
          </a>
          <a href="/app/tasks?view=all" className="group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition hover:border-violet/40">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet/10"><ListTodo className="size-4 text-violet-3" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 text-[13px]"><span className="block font-medium text-fg">{t("pullTask")}</span><span className="text-muted">{t("pullTaskSub")}</span></span>
            <ArrowRight className="size-3.5 shrink-0 text-subtle transition group-hover:text-fg" aria-hidden="true" />
          </a>
          {pending <= 2 ? (
          <a href="/app/focus" className="group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition hover:border-violet/40">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet/10"><Timer className="size-4 text-violet-3" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 text-[13px]"><span className="block font-medium text-fg">{t("short")}</span><span className="text-muted">{t("shortSub")}</span></span>
            <ArrowRight className="size-3.5 shrink-0 text-subtle transition group-hover:text-fg" aria-hidden="true" />
          </a>
          ) : null}
        </div>
      ) : tasks.length ? (
        <div className="mt-auto">
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
            <span className="tabular-nums">{t("doneN", { n: doneToday })}</span>
            <span className="tabular-nums">{t("leftN", { n: pending })}</span>
            <a href="/app/tasks" className="ml-auto inline-flex items-center gap-1 text-violet-3 hover:underline">{t("openList")}<ArrowRight className="size-3.5" aria-hidden="true" /></a>
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function OneThing() {
  const [v, setV] = useState("");
  const router = useRouter();
  const t = useTranslations("dash.c");
  const td = useTranslations("dash");
  function go(e: FormEvent) {
    e.preventDefault();
    router.push(`/app/coach?q=${encodeURIComponent(v.trim() ? t("oneThingPrompt", { v: v.trim() }) : "")}`);
  }
  return (
    <form onSubmit={go}>
      <label htmlFor="one-thing" className="text-[14px] text-fg-2">{t("oneThing")}</label>
      <div className="mt-3 flex gap-2">
        <Input id="one-thing" value={v} onChange={(e) => setV(e.target.value)} placeholder={t("oneThingPh")} maxLength={300} />
        <Button type="submit" disabled={!v.trim()} aria-label={td("planGoal")}><ArrowRight className="size-4" /></Button>
      </div>
    </form>
  );
}

export function CustomizeDashboard({ widgets, hidden }: { widgets: { id: string; label: string }[]; hidden: string[] }) {
  const [open, setOpen] = useState(false);
  const [h, setH] = useState<string[]>(hidden);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  const t = useTranslations("dash.c");
  const save = () => start(async () => {
    const r = await setHiddenWidgets(h);
    if (!r.ok) { toast("error", r.error); return; }
    setOpen(false); router.refresh();
  });
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setH(hidden); setOpen(true); }}><SlidersHorizontal className="size-3.5" />{t("customise")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("customiseTitle")}>
        <p className="text-[13.5px] text-muted">{t("customiseText")}</p>
        <div className="mt-3 divide-y divide-line">
          {widgets.map((w) => (
            <Toggle key={w.id} label={w.label} checked={!h.includes(w.id)} onChange={(on) => setH((x) => (on ? x.filter((y) => y !== w.id) : [...x, w.id]))} />
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button><Button onClick={save} loading={pending}>{t("save")}</Button></div>
      </Modal>
    </>
  );
}
