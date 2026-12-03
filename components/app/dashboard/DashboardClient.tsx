"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { SlidersHorizontal, ArrowRight, ListTodo } from "lucide-react";
import { Button, Modal, Toggle, Input } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { setHiddenWidgets } from "@/lib/actions/profile";
import { CompleteButton, QuickAdd, dueLabel, type TaskLite } from "@/components/app/tasks/TaskParts";

/** "+20 XP" once earned; otherwise how much focus the task still needs, linking to Execution Mode. */
function TaskXpHint({ task }: { task: TaskLite }) {
  const xp = task.difficulty === "easy" ? 10 : task.difficulty === "difficult" ? 40 : 20;
  const spent = Math.floor((task.time_spent_sec ?? 0) / 60);
  const need = Math.ceil((task.focus_required_sec ?? 0) / 60);
  const ready = task.xp_earned || (task.time_spent_sec ?? 0) >= (task.focus_required_sec ?? 0);
  if (task.status === "completed") return <span className="shrink-0 text-[11px] text-subtle">{task.xp_earned ? `+${xp} XP` : "No XP"}</span>;
  if (ready) return <span className="shrink-0 text-[11px] text-z-green">+{xp} XP ready</span>;
  return <a href={`/app/execute/${task.id}`} className="shrink-0 rounded-md px-1.5 py-1 text-[11px] text-subtle hover:bg-fg/[0.05] hover:text-fg" title={`Focus ${need} min on this task to earn ${xp} XP`}>{spent}/{need}m · +{xp} XP</a>;
}

export function TodayWidget({ tasks, today }: { tasks: TaskLite[]; today: string }) {
  return (
    <div className="flex flex-1 flex-col gap-3">
      {tasks.length ? (
        <ul className="space-y-1.5">
          {tasks.map((t) => {
            const due = t.status === "pending" ? dueLabel(t.due_date, today) : null;
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-fg/[0.03]">
                <CompleteButton task={t} size={20} />
                <span className={`min-w-0 flex-1 truncate text-[14px] ${t.status === "completed" ? "text-muted line-through decoration-fg/25" : ""}`}>{t.title}</span>
                {due && due.text !== "Today" ? <span className="shrink-0 text-[11.5px] text-z-pink">{due.text}</span> : null}
                <TaskXpHint task={t} />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-5 text-[13.5px] text-muted"><ListTodo className="size-5 text-violet-3" />Plan one small thing for today.</div>
      )}
      <div className="mt-auto"><QuickAdd defaultDue={today} placeholder="Add a task for today" /></div>
    </div>
  );
}

export function OneThing() {
  const [v, setV] = useState("");
  const router = useRouter();
  function go(e: FormEvent) {
    e.preventDefault();
    router.push(`/app/coach?q=${encodeURIComponent(v.trim() ? `The one thing I absolutely need to accomplish today: ${v.trim()}` : "")}`);
  }
  return (
    <form onSubmit={go}>
      <label htmlFor="one-thing" className="text-[14px] text-fg-2">What’s the one thing you absolutely need to accomplish today?</label>
      <div className="mt-3 flex gap-2">
        <Input id="one-thing" value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Finish my essay outline" maxLength={300} />
        <Button type="submit" disabled={!v.trim()} aria-label="Plan it with the coach"><ArrowRight className="size-4" /></Button>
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
  const save = () => start(async () => {
    const r = await setHiddenWidgets(h);
    if (!r.ok) { toast("error", r.error); return; }
    setOpen(false); router.refresh();
  });
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setH(hidden); setOpen(true); }}><SlidersHorizontal className="size-3.5" />Customize</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Customize your dashboard">
        <p className="text-[13.5px] text-muted">Choose what appears on Home. Extra widgets can be unlocked in the Rewards Store.</p>
        <div className="mt-3 divide-y divide-line">
          {widgets.map((w) => (
            <Toggle key={w.id} label={w.label} checked={!h.includes(w.id)} onChange={(on) => setH((x) => (on ? x.filter((y) => y !== w.id) : [...x, w.id]))} />
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save} loading={pending}>Save</Button></div>
      </Modal>
    </>
  );
}
