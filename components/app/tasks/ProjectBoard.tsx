"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ListTodo, Flag, RotateCcw } from "lucide-react";
import { Button, EmptyState, PageHeader, ProgressBar, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { markProjectComplete, reopenProject } from "@/lib/actions/tasks";
import { QuickAdd, TaskCard, TaskEditor, colorDot, type Option, type TaskLite } from "./TaskParts";

export function ProjectBoard({ project, tasks, today, projects, categories, xp }: { project: { id: string; name: string; color: string; completed: boolean }; tasks: TaskLite[]; today: string; projects: Option[]; categories: Option[]; xp: { reward: number; minTasks: number } }) {
  const [editing, setEditing] = useState<TaskLite | null>(null);
  const [pending, start] = useTransition();
  const { reward, toast } = useFeedback();
  const router = useRouter();
  const t = useTranslations("proj");
  const td = useTranslations("tasks");
  const done = tasks.filter((t) => t.status === "completed").length;
  const open = tasks.filter((t) => t.status === "pending");
  const closed = tasks.filter((t) => t.status === "completed");
  return (
    <>
      <PageHeader title={project.name}
        subtitle={<span className="inline-flex items-center gap-2"><span className={`size-2.5 rounded-full ${colorDot[project.color]}`} />{t("doneOf", { done, total: tasks.length })}{project.completed ? <Pill tone="green">{t("completed")}</Pill> : null}</span>}
        actions={project.completed ? (
          <Button variant="secondary" loading={pending} onClick={() => start(async () => { const r = await reopenProject(project.id); if (!r.ok) toast("error", r.error); else router.refresh(); })}><RotateCcw className="size-4" />{t("reopenProject")}</Button>
        ) : tasks.length > 0 && done === tasks.length ? (
          <Button loading={pending} onClick={() => start(async () => { const r = await markProjectComplete(project.id); if (!r.ok) { toast("error", r.error); return; } toast("success", t("completedToast", { name: project.name }), r.data.xp === 0 ? t("xpHint", { min: xp.minTasks, xp: xp.reward }) : undefined); reward(r.data); router.refresh(); })}><Flag className="size-4" />{t("complete")}</Button>
        ) : undefined} />
      <ProgressBar value={tasks.length ? (done / tasks.length) * 100 : 0} className="mb-6" label={t("progress")} />
      {!project.completed ? <div className="mb-4"><QuickAdd projectId={project.id} placeholder={t("addTo", { name: project.name })} /></div> : null}
      {!project.completed && tasks.length > 0 && done < tasks.length ? <p className="mb-4 text-[12.5px] text-muted">{t("finishAll", { min: xp.minTasks, xp: xp.reward })}</p> : null}
      {tasks.length === 0 ? (
        <EmptyState icon={<ListTodo className="size-5" />} title={t("emptyProj")} body={t("emptyProjBody")} />
      ) : (
        <div className="space-y-6">
          <ul className="space-y-2">{open.map((t) => <TaskCard key={t.id} task={t} today={today} onOpen={setEditing} showProject={false} />)}</ul>
          {closed.length ? (
            <section aria-label={td("groupDone")}>
              <h2 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wider text-subtle">{td("groupDone")}</h2>
              <ul className="space-y-2">{closed.map((t) => <TaskCard key={t.id} task={t} today={today} onOpen={setEditing} showProject={false} />)}</ul>
            </section>
          ) : null}
        </div>
      )}
      <TaskEditor open={!!editing} onClose={() => setEditing(null)} task={editing} projects={projects} categories={categories} today={today} />
    </>
  );
}
