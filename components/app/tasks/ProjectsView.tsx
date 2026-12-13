"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { SectionTabs } from "@/components/app/SectionTabs";
import { FolderKanban, Plus, Archive, ArchiveRestore, Trash2, Tag, X, Pencil } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, ProgressBar, Select, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { createCategory, createProject, deleteCategory, deleteProject, updateProject, reopenProject } from "@/lib/actions/tasks";
import { colorDot } from "./TaskParts";

type Project = { id: string; name: string; color: string; archived: boolean; completed: boolean; total: number; done: number };
const COLORS = ["violet", "blue", "green", "pink", "orange", "slate"] as const;

export function ProjectsView({ projects, categories, maxProjects, planName }: { projects: Project[]; categories: { id: string; name: string; color: string }[]; maxProjects: number | null; planName: string }) {
  const [edit, setEdit] = useState<Project | null>(null);
  const [creating, setCreating] = useState(false);
  const [pending, start] = useTransition();
  const [catName, setCatName] = useState("");
  const [confirm, setConfirm] = useState<Project | null>(null);
  const { toast } = useFeedback();
  const nv = useTranslations("shell.nav");
  const t = useTranslations("proj");
  const router = useRouter();
  const active = projects.filter((p) => !p.archived);
  const archived = projects.filter((p) => p.archived);

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input = { name: String(f.get("name")), color: f.get("color") as (typeof COLORS)[number] };
    start(async () => {
      const r = edit ? await updateProject(edit.id, input) : await createProject(input);
      if (!r.ok) { toast("error", r.error); return; }
      toast("success", edit ? t("updated") : t("created"));
      setEdit(null); setCreating(false); router.refresh();
    });
  }
  const archive = (p: Project, archived: boolean) => start(async () => {
    const r = await updateProject(p.id, { name: p.name, color: p.color as (typeof COLORS)[number], archived });
    if (!r.ok) toast("error", r.error); else router.refresh();
  });
  const remove = (p: Project, withTasks: boolean) => start(async () => {
    const r = await deleteProject(p.id, withTasks);
    if (!r.ok) toast("error", r.error); else { toast("success", t("deleted")); setConfirm(null); router.refresh(); }
  });
  const addCat = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await createCategory({ name: catName, color: COLORS[categories.length % COLORS.length] });
      if (!r.ok) toast("error", r.error); else { setCatName(""); router.refresh(); }
    });
  };

  return (
    <>
      <SectionTabs label={nv("tasksTabs")} current="/app/projects" items={[{ href: "/app/tasks", label: nv("tasks") }, { href: "/app/projects", label: nv("projects") }]} />
      <PageHeader title={t("title")} subtitle={maxProjects === null ? t("subUnlimited") : t("subLimited", { plan: planName, max: maxProjects, used: active.length })}
        actions={active.length || archived.length ? <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("new")}</Button> : null} />

      {active.length === 0 ? (
        <EmptyState icon={<FolderKanban className="size-5" />} title={t("emptyTitle")} body={t("emptyBody")} action={<Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("create")}</Button>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {active.map((p) => {
            const pct = p.total ? (p.done / p.total) * 100 : 0;
            return (
              <li key={p.id}>
                <Card className="group flex h-full flex-col p-5 transition hover:border-line-strong">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/app/projects/${p.id}`} className="flex min-h-8 min-w-0 items-center gap-2.5">
                      <span className={`size-3 shrink-0 rounded-full ${colorDot[p.color]}`} aria-hidden="true" />
                      <span className="truncate text-[15px] font-semibold hover:underline">{p.name}</span>
                    </Link>
                    <span className="-mr-1.5 flex gap-0.5">
                      <button type="button" onClick={() => setEdit(p)} aria-label={t("edit", { name: p.name })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-fg/[0.06] hover:text-fg"><Pencil className="size-3.5" /></button>
                      <button type="button" onClick={() => archive(p, true)} aria-label={t("archive", { name: p.name })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-fg/[0.06] hover:text-fg"><Archive className="size-3.5" /></button>
                      <button type="button" onClick={() => setConfirm(p)} aria-label={t("delete", { name: p.name })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-z-pink/10 hover:text-z-pink"><Trash2 className="size-3.5" /></button>
                    </span>
                  </div>
                  <p className="mt-4 text-[13px] text-muted">{t("doneOf", { done: p.done, total: p.total })}</p>
                  <ProgressBar value={pct} className="mt-2" label={t("progressOf", { name: p.name })} tone={pct === 100 ? "green" : "violet"} />
                  <Link href={`/app/projects/${p.id}`} className="mt-4 text-[13px] font-medium text-violet-3 hover:underline">{t("open")}</Link>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {archived.length ? (
        <section className="mt-8" aria-labelledby="arch">
          <h2 id="arch" className="mb-2 text-[12.5px] font-semibold uppercase tracking-wider text-subtle">{t("archived")}</h2>
          <ul className="space-y-2">
            {archived.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[13.5px]">
                <span className="flex items-center gap-2 text-muted"><span className={`size-2.5 rounded-full ${colorDot[p.color]}`} /><Link href={`/app/projects/${p.id}`} className="hover:underline">{p.name}</Link> · {p.done}/{p.total}{p.completed ? <Pill tone="green">{t("completed")}</Pill> : null}</span>
                <span className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => p.completed ? start(async () => { const r = await reopenProject(p.id); if (!r.ok) toast("error", r.error); else router.refresh(); }) : archive(p, false)}><ArchiveRestore className="size-3.5" />{p.completed ? t("reopen") : t("restore")}</Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(p)}><Trash2 className="size-3.5" />{t("del")}</Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Card className="mt-8 p-5" aria-labelledby="cats">
        <CardHeader id="cats" title={t("cats")} subtitle={t("catsSub")} />
        <div className="flex flex-wrap gap-2">
          {categories.length === 0 ? <p className="text-[13px] text-muted">{t("noCats")}</p> : categories.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-line py-1 pl-2.5 pr-1 text-[13px]">
              <Tag className="size-3 text-muted" aria-hidden="true" />{c.name}
              <button type="button" onClick={() => start(async () => { await deleteCategory(c.id); router.refresh(); })} aria-label={t("delCat", { name: c.name })} className="grid size-5 place-items-center rounded-full text-subtle hover:text-z-pink"><X className="size-3" /></button>
            </span>
          ))}
        </div>
        <form onSubmit={addCat} className="mt-4 flex max-w-md gap-2">
          <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder={t("newCat")} aria-label={t("newCatLabel")} maxLength={30} />
          <Button type="submit" variant="secondary" disabled={!catName.trim()} loading={pending}>{t("add")}</Button>
        </form>
        <p className="mt-3 flex items-start gap-2 text-[12px] text-subtle"><Pill tone="neutral" className="shrink-0">{t("tip")}</Pill><span className="min-w-0">{t("tipBody")}</span></p>
      </Card>

      <Modal open={creating || !!edit} onClose={() => { setCreating(false); setEdit(null); }} title={edit ? t("editTitle") : t("new")}>
        <form onSubmit={save} className="space-y-4" key={edit?.id ?? "new"}>
          <Field label={t("name")} htmlFor="p-name"><Input id="p-name" name="name" required maxLength={60} defaultValue={edit?.name ?? ""} autoFocus /></Field>
          <Field label={t("colour")} htmlFor="p-color"><Select id="p-color" name="color" defaultValue={edit?.color ?? "violet"}>{COLORS.map((c) => <option key={c} value={c}>{t(`color.${c}`)}</option>)}</Select></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => { setCreating(false); setEdit(null); }}>{t("cancel")}</Button><Button type="submit" loading={pending}>{edit ? t("save") : t("create")}</Button></div>
        </form>
      </Modal>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={t("delTitle", { name: confirm?.name ?? "" })}>
        <p className="text-[14px] text-muted">{t("delBody", { n: confirm?.total ?? 0 })}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>{t("cancel")}</Button>
          <Button variant="secondary" onClick={() => confirm && remove(confirm, false)} loading={pending}>{t("keep")}</Button>
          <Button variant="danger" onClick={() => confirm && remove(confirm, true)} loading={pending}>{t("delAll")}</Button>
        </div>
      </Modal>
    </>
  );
}

export function ProjectTasks({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
