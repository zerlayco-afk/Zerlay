"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Gauge, Check, CalendarDays, Clock3, Repeat, Trash2, Plus, Play, ListChecks, X } from "lucide-react";
import { Button, Field, Input, Modal, Pill, Select, Textarea, type PillTone } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import {
  addSubtask, createTask, deleteTask, getSubtasks, setTaskDone, updateTask, type TaskInputT,
} from "@/lib/actions/tasks";
import { useLocale, useTranslations } from "next-intl";
import { fmtDay } from "@/lib/i18n/locale";

export type TaskLite = {
  id: string; title: string; description: string; priority: "low" | "medium" | "high"; difficulty: "easy" | "medium" | "difficult";
  due_date: string | null; estimate_min: number | null; recurrence: string; status: "pending" | "completed";
  project_id: string | null; project_name: string | null; project_color: string | null;
  category_id: string | null; category_name: string | null; category_color: string | null;
  subtasks_total: number; subtasks_done: number;
  time_spent_sec?: number; created_at?: string; completed_day?: string | null;
  focus_verified?: boolean; focus_target_min?: number; focus_required_sec?: number;
};
export type Option = { id: string; name: string; color?: string };

export const colorDot: Record<string, string> = {
  violet: "bg-violet", blue: "bg-z-blue", green: "bg-z-green", pink: "bg-z-pink", orange: "bg-z-orange", slate: "bg-subtle",
};
const prioTone: Record<string, PillTone> = { high: "pink", medium: "orange", low: "blue" };

/** Returns a function that labels a due date relative to today, in the user's language. */
export function useDueLabel() {
  const t = useTranslations("task.due");
  const lc = useLocale();
  return (due: string | null, today: string) => {
    if (!due) return null;
    if (due === today) return { text: t("today"), tone: "orange" as PillTone, isToday: true };
    const d = Math.round((new Date(`${due}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86400000);
    if (d < 0) return { text: d === -1 ? t("yesterday") : t("overdue", { n: -d }), tone: "pink" as PillTone, isToday: false };
    if (d === 1) return { text: t("tomorrow"), tone: "blue" as PillTone, isToday: false };
    return { text: fmtDay(due, lc), tone: "neutral" as PillTone, isToday: false };
  };
}

/** Round checkbox that completes a task with a server-validated reward. */
export function CompleteButton({ task, size = 22, onDone }: { task: { id: string; title: string; status: string }; size?: number; onDone?: (done: boolean) => void }) {
  const [done, setDone] = useState(task.status === "completed");
  const [pending, start] = useTransition();
  const { reward, toast } = useFeedback();
  const router = useRouter();
  const t = useTranslations("task");
  useEffect(() => setDone(task.status === "completed"), [task.status]);
  return (
    <button type="button" aria-pressed={done} disabled={pending} aria-label={t(done ? "reopen" : "complete", { title: task.title })}
      onClick={() => {
        const next = !done;
        setDone(next); // optimistic
        start(async () => {
          const r = await setTaskDone(task.id, next);
          if (!r.ok) { setDone(!next); toast("error", r.error); return; }
          if (next) reward(r.data);
          onDone?.(next);
          router.refresh();
        });
      }}
      style={{ width: size, height: size }}
      className={`hit-expand relative grid shrink-0 place-items-center rounded-full border-2 transition-all before:absolute before:-inset-2.5 before:content-[''] ${done ? "border-z-green bg-z-green text-ink-950" : "border-fg/25 hover:border-z-green hover:bg-z-green/10"} ${pending ? "opacity-70" : ""}`}>
      {done ? <Check className="size-[60%] animate-[check-pop_.35s_ease-out]" strokeWidth={3.2} aria-hidden="true" /> : null}
    </button>
  );
}

/** Focus logged on a task. It counts toward goals and achievements once it reaches the task's focus target. */
export function FocusChip({ task }: { task: TaskLite }) {
  const t = useTranslations("task");
  const spent = Math.floor((task.time_spent_sec ?? 0) / 60);
  if (task.focus_verified || task.focus_required_sec === undefined || (task.time_spent_sec ?? 0) >= task.focus_required_sec) {
    return spent ? <span className={`inline-flex items-center gap-1 ${task.focus_required_sec !== undefined ? "text-z-green" : ""}`} title={t("focusTitle")}><Clock3 className="size-3" aria-hidden="true" />{t("focused", { n: spent })}</span> : null;
  }
  // Show the task's full focus time (the same minutes as the timer and the AI estimate); it counts once 80% of it is done.
  const need = task.focus_target_min ?? Math.ceil(task.focus_required_sec / 60);
  if (need === 0 || task.focus_required_sec === 0) return null;
  return (
    <span className="inline-flex items-center gap-1" title={t("focusNeed", { n: Math.ceil(task.focus_required_sec / 60) })}>
      <Clock3 className="size-3" aria-hidden="true" />{t("focusProgress", { spent: Math.min(spent, need), need })}
    </span>
  );
}

export function TaskCard({ task, today, onOpen, showProject = true }: { task: TaskLite; today: string; onOpen: (t: TaskLite) => void; showProject?: boolean }) {
  const t = useTranslations("task");
  const lc = useLocale();
  const dueLabel = useDueLabel();
  const due = task.status === "pending" ? dueLabel(task.due_date, today) : null;
  const done = task.status === "completed";
  return (
    <li className={`group flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-all hover:border-line-strong ${done ? "border-line bg-transparent" : "border-line bg-ink-900"}`}>
      <span className="pt-0.5"><CompleteButton task={task} /></span>
      <button type="button" onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-[14.5px] font-medium transition-colors ${done ? "text-muted line-through decoration-fg/25" : "text-fg"}`}>{task.title}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
          <Pill tone={prioTone[task.priority]}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" /><span className="sr-only">{t("prioritySr")}</span>{t(`prio.${task.priority}`)}</Pill>
          {task.difficulty !== "medium" ? <Pill tone="neutral"><Gauge className="size-3" aria-hidden="true" /><span className="sr-only">{t("difficultySr")}</span>{t(`diff.${task.difficulty}`)}</Pill> : null}
          {due ? <Pill tone={due.tone}><CalendarDays className="size-3" aria-hidden="true" />{due.text}</Pill> : null}
          <FocusChip task={task} />
          {done && task.completed_day ? <span>{t("doneOn", { date: fmtDay(task.completed_day, lc) })}</span> : null}
          {task.recurrence !== "none" ? <span className="inline-flex items-center gap-1"><Repeat className="size-3" aria-hidden="true" />{t.has(`rec.${task.recurrence}`) ? t(`rec.${task.recurrence}`) : task.recurrence}</span> : null}
          {task.subtasks_total && !done ? <span className="inline-flex items-center gap-1"><ListChecks className="size-3" aria-hidden="true" />{task.subtasks_done}/{task.subtasks_total}</span> : null}
          {showProject && task.project_name ? <span className="inline-flex items-center gap-1"><span className={`size-2 rounded-full ${colorDot[task.project_color ?? "violet"]}`} />{task.project_name}</span> : null}
          {task.category_name ? <span className="inline-flex items-center gap-1 rounded-md border border-line px-1.5">{task.category_name}</span> : null}
        </span>
      </button>
      {!done ? (
        <a href={`/app/execute/${task.id}`} className="hidden size-8 shrink-0 self-center place-items-center rounded-lg text-muted hover:bg-fg/[0.06] hover:text-fg group-hover:grid sm:grid" aria-label={t("startTask", { title: task.title })} title={t("start")}>
          <Play className="size-4" aria-hidden="true" />
        </a>
      ) : null}
    </li>
  );
}

export function QuickAdd({ defaultDue, projectId, placeholder }: { defaultDue?: string | null; projectId?: string | null; placeholder?: string }) {
  const tt = useTranslations("task");
  const [title, setTitle] = useState("");
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    start(async () => {
      const r = await createTask({ title: t, dueDate: defaultDue ?? null, projectId: projectId ?? null });
      if (!r.ok) { toast("error", r.error); return; }
      setTitle("");
      router.refresh();
    });
  }
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2 rounded-xl border border-dashed border-line-strong bg-fg/[0.02] px-3 py-1.5 focus-within:border-violet/50">
      <Plus className="size-4 shrink-0 text-muted" aria-hidden="true" />
      <label className="sr-only" htmlFor={`quick-${projectId ?? "all"}`}>{tt("newTask")}</label>
      <input id={`quick-${projectId ?? "all"}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={placeholder ?? tt("addTask")}
        className="h-8 min-w-0 flex-1 bg-transparent text-[14px] text-fg placeholder:text-subtle focus:outline-none" />
      <Button type="submit" size="sm" disabled={!title.trim()} loading={pending}>{tt("add")}</Button>
    </form>
  );
}

export function TaskEditor({ open, onClose, task, projects, categories, today, defaults }: {
  open: boolean; onClose: () => void; task: TaskLite | null; projects: Option[]; categories: Option[]; today: string; defaults?: Partial<TaskInputT>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [subs, setSubs] = useState<{ id?: string; title: string; status?: string }[]>([]);
  const [newSub, setNewSub] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { toast } = useFeedback();
  const router = useRouter();
  const tt = useTranslations("task");

  useEffect(() => {
    setError(null); setConfirmDelete(false); setNewSub("");
    if (open && task?.subtasks_total) getSubtasks(task.id).then((r) => r.ok && setSubs(r.data));
    else setSubs([]);
  }, [open, task]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input: TaskInputT = {
      title: String(f.get("title") || ""),
      description: String(f.get("description") || ""),
      priority: f.get("priority") as TaskInputT["priority"],
      difficulty: f.get("difficulty") as TaskInputT["difficulty"],
      dueDate: (f.get("dueDate") as string) || null,
      estimateMin: f.get("estimate") ? Number(f.get("estimate")) : null,
      recurrence: f.get("recurrence") as TaskInputT["recurrence"],
      projectId: (f.get("projectId") as string) || null,
      categoryId: (f.get("categoryId") as string) || null,
      subtasks: task ? undefined : subs.map((s) => s.title),
    };
    setError(null);
    start(async () => {
      const r = task ? await updateTask(task.id, input) : await createTask(input);
      if (!r.ok) { setError(r.error); return; }
      toast("success", tt(task ? "updated" : "created"));
      onClose();
      router.refresh();
    });
  }

  async function addSub() {
    const t = newSub.trim();
    if (!t) return;
    if (!task) { setSubs((s) => [...s, { title: t }]); setNewSub(""); return; }
    const r = await addSubtask(task.id, t);
    if (!r.ok) { toast("error", r.error); return; }
    setSubs((s) => [...s, { id: r.data.id, title: t, status: "pending" }]);
    setNewSub("");
    router.refresh();
  }

  async function toggleSub(i: number) {
    const s = subs[i];
    if (!s.id) return;
    const next = s.status !== "completed";
    setSubs((x) => x.map((y, j) => (j === i ? { ...y, status: next ? "completed" : "pending" } : y)));
    const r = await setTaskDone(s.id, next);
    if (!r.ok) toast("error", r.error);
    router.refresh();
  }

  async function removeSub(i: number) {
    const s = subs[i];
    setSubs((x) => x.filter((_, j) => j !== i));
    if (s.id) { await deleteTask(s.id); router.refresh(); }
  }

  function remove() {
    if (!task) return;
    start(async () => {
      const r = await deleteTask(task.id);
      if (!r.ok) { setError(r.error); return; }
      toast("success", tt("deleted"));
      onClose();
      router.refresh();
    });
  }

  const d = { ...defaults };
  return (
    <Modal open={open} onClose={onClose} title={tt(task ? "edit" : "newTask")} wide>
      <form onSubmit={onSubmit} className="space-y-4" key={task?.id ?? "new"}>
        {error ? <p role="alert" className="rounded-lg bg-z-pink/10 px-3 py-2 text-[13px] text-z-pink">{error}</p> : null}
        <Field label={tt("title")} htmlFor="t-title"><Input id="t-title" name="title" required maxLength={160} defaultValue={task?.title ?? d.title ?? ""} autoFocus /></Field>
        <Field label={tt("description")} htmlFor="t-desc"><Textarea id="t-desc" name="description" maxLength={4000} defaultValue={task?.description ?? ""} placeholder={tt("descPh")} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={tt("dueDate")} htmlFor="t-due"><Input id="t-due" name="dueDate" type="date" defaultValue={task?.due_date ?? d.dueDate ?? ""} min="2000-01-01" /></Field>
          <Field label={tt("priority")} htmlFor="t-prio"><Select id="t-prio" name="priority" defaultValue={task?.priority ?? "medium"}><option value="high">{tt("prio.high")}</option><option value="medium">{tt("prio.medium")}</option><option value="low">{tt("prio.low")}</option></Select></Field>
          <Field label={tt("difficulty")} htmlFor="t-diff" hint={tt("diffHint")}><Select id="t-diff" name="difficulty" defaultValue={task?.difficulty ?? "medium"}><option value="easy">{tt("diff.easy")}</option><option value="medium">{tt("diff.medium")}</option><option value="difficult">{tt("diff.difficult")}</option></Select></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={tt("estimate")} htmlFor="t-est"><Input id="t-est" name="estimate" type="number" min={1} max={1440} defaultValue={task?.estimate_min ?? ""} /></Field>
          <Field label={tt("repeat")} htmlFor="t-rep"><Select id="t-rep" name="recurrence" defaultValue={task?.recurrence ?? "none"}><option value="none">{tt("rec.none")}</option><option value="daily">{tt("rec.daily")}</option><option value="weekly">{tt("rec.weekly")}</option><option value="weekdays">{tt("rec.gold", { name: tt("rec.weekdays") })}</option><option value="monthly">{tt("rec.gold", { name: tt("rec.monthly") })}</option></Select></Field>
          <Field label={tt("project")} htmlFor="t-proj"><Select id="t-proj" name="projectId" defaultValue={task?.project_id ?? d.projectId ?? ""}><option value="">{tt("noProject")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        </div>
        <Field label={tt("category")} htmlFor="t-cat" hint={categories.length ? undefined : tt("catHint")}>
          <Select id="t-cat" name="categoryId" defaultValue={task?.category_id ?? ""}><option value="">{tt("noCategory")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        </Field>

        <div>
          <p className="mb-1.5 text-[13px] font-medium text-fg-2">{tt("subtasks")}</p>
          <ul className="space-y-1.5">
            {subs.map((s, i) => (
              <li key={s.id ?? i} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
                {s.id ? (
                  <button type="button" onClick={() => toggleSub(i)} aria-pressed={s.status === "completed"} aria-label={tt("toggleSub", { title: s.title })}
                    className={`relative grid size-[18px] shrink-0 place-items-center rounded-full border-2 before:absolute before:-inset-2.5 before:content-[''] ${s.status === "completed" ? "border-z-green bg-z-green text-ink-950" : "border-fg/25"}`}>
                    {s.status === "completed" ? <Check className="size-3" strokeWidth={3} /> : null}
                  </button>
                ) : <span className="size-1.5 rounded-full bg-violet-2" />}
                <span className={`flex-1 text-[13.5px] ${s.status === "completed" ? "text-muted line-through" : ""}`}>{s.title}</span>
                <button type="button" onClick={() => removeSub(i)} aria-label={tt("removeSub", { title: s.title })} className="-my-1 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-md text-subtle hover:bg-fg/[0.06] hover:text-z-pink"><X className="size-4" /></button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <Input value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSub(); } }} placeholder={tt("addStep")} aria-label={tt("newSub")} maxLength={160} />
            <Button variant="secondary" onClick={addSub} disabled={!newSub.trim()}>{tt("add")}</Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          {task ? (
            confirmDelete ? (
              <span className="flex items-center gap-2 text-[13px]">{tt("deleteQ")}
                <Button variant="danger" size="sm" onClick={remove} loading={pending}>{tt("delete")}</Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>{tt("cancel")}</Button>
              </span>
            ) : <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" />{tt("delete")}</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>{tt("cancel")}</Button>
            <Button type="submit" loading={pending}>{tt(task ? "save" : "create")}</Button>
          </div>
        </div>
        {task ? <p className="text-[12px] text-subtle">{tt("todayIs", { today })}</p> : null}
      </form>
    </Modal>
  );
}
