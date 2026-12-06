import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getEntitlements } from "@/lib/server/entitlements";
import { listCategories, listProjects } from "@/lib/server/tasks";
import { ProjectsView } from "@/components/app/tasks/ProjectsView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("proj"))("title") };
}

export default async function ProjectsPage() {
  const user = await requireUser();
  const [projects, categories, ent] = await Promise.all([listProjects(user.id), listCategories(user.id), getEntitlements(user.id)]);
  return <ProjectsView projects={projects} categories={categories} maxProjects={ent.plan.maxProjects} planName={ent.plan.name} />;
}
