"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Search, SlidersHorizontal, ListTodo, CalendarClock, AlertTriangle, Inbox, CheckCircle2, Layers } from "lucide-react";
import { Button, EmptyState, Input, PageHeader, Select } from "@/components/app/ui";
import { QuickAdd, TaskCard, TaskEditor, type Option, type TaskLite } from "./TaskParts";
import { ScrollRow } from "@/components/app/ScrollRow";
import { useLocale, useTranslations } from "next-intl";
import { SectionTabs } from "@/components/app/SectionTabs";
import { fmtDay } from "@/lib/i18n/locale";

const VIEWS = [
  { id: "today", icon: ListTodo },
  { id: "all", icon: Layers },
  { id: "upcoming", icon: CalendarClock },
  { id: "overdue", icon: AlertTriangle },
  { id: "nodate", icon: Inbox },
  { id: "completed", icon: CheckCircle2 },
] as const;

export function TaskBoard({ tasks, counts, view, q, projects, categories, today }: {
  tasks: TaskLite[]; counts: Record<string, number>; view: string; q: string; projects: Option[]; categories: Option[]; today: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const nv = useTranslations("shell.nav");
  const t = useTranslations("tasks");
  const tt = useTranslations("task");
  const tc = useTranslations("dash.c");
  const lc = useLocale();
  const [editing, setEditing] = useState<TaskLite | null>(null);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState(q);
  const [showFilters, setShowFilters] = useState(false);
  const [prio, setPrio] = useState("");
  const [diff, setDiff] = useState("");
  const [proj, setProj] = useState("");
  const [cat, setCat] = useState("");
  const activeFilters = [prio, diff, proj, cat].filter(Boolean).length;
  const [sort, setSort] = useState("due");

  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
    router.push(`/app/tasks?${p.toString()}`);
  };

  const filtered = useMemo(() => {
    const list = tasks.filter((t) => (!prio || t.priority === prio) && (!diff || t.difficulty === diff) && (!proj || t.project_id === proj) && (!cat || t.category_id === cat));
    const rank = { high: 0, medium: 1, low: 2 } as const;
    if (sort === "priority") return [...list].sort((a, b) => rank[a.priority] - rank[b.priority]);
    if (sort === "newest") return [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    if (sort === "longest") return [...list].sort((a, b) => (b.estimate_min ?? -1) - (a.estimate_min ?? -1));
    if (sort === "shortest") return [...list].sort((a, b) => (a.estimate_min ?? 1e9) - (b.estimate_min ?? 1e9));
    return list; // server order: open first, by due date, then priority
  }, [tasks, prio, diff, proj, cat, sort]);

  const groups = useMemo(() => {
    if ((view !== "upcoming" && view !== "all") || sort !== "due") return [{ key: "", items: filtered }];
    const map = new Map<string, TaskLite[]>();
    for (const task of filtered) {
      const k = task.status === "completed" ? t("groupDone") : task.due_date ? fmtDay(task.due_date, lc, { weekday: true }) : t("groupNoDate");
      map.set(k, [...(map.get(k) ?? []), task]);
    }
    return [...map.entries()].map(([key, items]) => ({ key, items }));
  }, [filtered, view, sort, t, lc]);

  return (
    <>
      <SectionTabs label={nv("tasksTabs")} current="/app/tasks" items={[{ href: "/app/tasks", label: nv("tasks") }, { href: "/app/projects", label: nv("projects") }]} />
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" />{tt("newTask")}</Button>} />

      <ScrollRow className="mb-4" role="tablist" label={t("views")}>
        {VIEWS.map(({ id, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => go({ view: id })}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] transition ${view === id ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>
            <Icon className={`size-3.5 ${id === "overdue" && counts.overdue ? "text-z-pink" : ""}`} aria-hidden="true" />{t(`v.${id}`)}
            <span className="rounded-full bg-fg/[0.07] px-1.5 text-[11px] tabular-nums">{counts[id] ?? 0}</span>
          </button>
        ))}
      </ScrollRow>

      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto_auto]">
        <form onSubmit={(e) => { e.preventDefault(); go({ q: search }); }} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="pl-9" />
        </form>
        <Button variant="secondary" className="sm:hidden" aria-expanded={showFilters} aria-controls="task-filters" onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal className="size-4" />{t("filters")}{activeFilters ? <span className="rounded-full bg-violet/20 px-1.5 text-[11px] tabular-nums text-violet-3">{activeFilters}</span> : null}
        </Button>
        <div id="task-filters" className={`${showFilters ? "grid" : "hidden"} col-span-2 grid-cols-2 gap-2 sm:contents`}>
        <Select aria-label={t("fPrio")} value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">{t("anyPrio")}</option><option value="high">{tt("prio.high")}</option><option value="medium">{tt("prio.medium")}</option><option value="low">{tt("prio.low")}</option></Select>
        <Select aria-label={t("fDiff")} value={diff} onChange={(e) => setDiff(e.target.value)}><option value="">{t("anyDiff")}</option><option value="easy">{tt("diff.easy")}</option><option value="medium">{tt("diff.medium")}</option><option value="difficult">{tt("diff.difficult")}</option></Select>
        <Select aria-label={t("fProj")} value={proj} onChange={(e) => setProj(e.target.value)}><option value="">{t("allProj")}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select aria-label={t("fCat")} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">{t("allCat")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        <Select className="col-span-2 sm:col-span-1" aria-label={t("sort")} value={sort} onChange={(e) => setSort(e.target.value)}>{(["due", "priority", "newest", "shortest", "longest"] as const).map((k) => <option key={k} value={k}>{t(`s.${k}`)}</option>)}</Select>
        </div>
      </div>

      {view !== "completed" ? <div className="mb-4"><QuickAdd defaultDue={view === "today" ? today : null} placeholder={view === "today" ? tc("addToday") : tt("addTask")} /></div> : null}

      {filtered.length === 0 ? (
        <EmptyState icon={<ListTodo className="size-5" />}
          title={t(q ? "e.search" : view === "overdue" ? "e.overdue" : view === "completed" ? "e.completed" : "e.empty")}
          body={t(q ? "e.searchBody" : view === "overdue" ? "e.overdueBody" : "e.emptyBody")}
          action={view === "overdue" ? <Link className="text-[13px] text-violet-3 hover:underline" href="/app/tasks?view=today">{t("e.goToday")}</Link> : <Button onClick={() => setCreating(true)}><Plus className="size-4" />{tt("newTask")}</Button>} />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.key || "all"} aria-label={g.key || t("tasksSr")}>
              {g.key ? <h2 className="mb-2 text-[12.5px] font-semibold uppercase tracking-wider text-subtle">{g.key}</h2> : null}
              <ul className="space-y-2">{g.items.map((t) => <TaskCard key={t.id} task={t} today={today} onOpen={setEditing} />)}</ul>
            </section>
          ))}
        </div>
      )}

      <TaskEditor open={creating || !!editing} onClose={() => { setCreating(false); setEditing(null); }} task={editing} projects={projects} categories={categories} today={today}
        defaults={{ dueDate: view === "today" ? today : null }} />
    </>
  );
}
