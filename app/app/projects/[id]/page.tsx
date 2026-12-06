import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { listCategories, listProjects, listTasks } from "@/lib/server/tasks";
import { localDay } from "@/lib/server/time";
import { getConfig } from "@/lib/server/config";
import { ProjectBoard } from "@/components/app/tasks/ProjectBoard";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("proj"))("titleOne") };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [project] = await sql<{ id: string; name: string; color: string; completed: boolean }[]>`select id, name, color, completed_at is not null as completed from projects where id = ${id} and user_id = ${user.id}`;
  if (!project) notFound();
  const today = localDay(user.timezone);
  const [tasks, projects, categories] = await Promise.all([listTasks(user.id, today, { projectId: id }), listProjects(user.id), listCategories(user.id)]);
  const [cfg, t] = await Promise.all([getConfig(), getTranslations("proj")]);
  return (
    <>
      <Link href="/app/projects" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-4" />{t("back")}</Link>
      <ProjectBoard project={project} tasks={tasks} today={today} projects={projects.filter((p) => !p.archived)} categories={categories} xp={{ reward: cfg.xp.projectComplete, minTasks: cfg.xp.projectMinTasks }} />
    </>
  );
}
