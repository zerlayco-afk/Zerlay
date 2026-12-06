import type { Metadata } from "next";
import { requireUser } from "@/lib/server/auth";
import { listCategories, listProjects, listTasks, taskCounts, type TaskView } from "@/lib/server/tasks";
import { localDay } from "@/lib/server/time";
import { TaskBoard } from "@/components/app/tasks/TaskBoard";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("tasks"))("title") };
}
const VIEWS: TaskView[] = ["today", "upcoming", "overdue", "nodate", "completed", "all"];

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const view = (VIEWS.includes(sp.view as TaskView) ? sp.view : "today") as TaskView;
  const today = localDay(user.timezone);
  const [tasks, counts, projects, categories] = await Promise.all([
    listTasks(user.id, today, { view, q: sp.q }),
    taskCounts(user.id, today),
    listProjects(user.id),
    listCategories(user.id),
  ]);
  return (
    <TaskBoard tasks={tasks} counts={counts} view={view} q={sp.q ?? ""} today={today}
      projects={projects.filter((p) => !p.archived).map((p) => ({ id: p.id, name: p.name, color: p.color }))} categories={categories} />
  );
}
