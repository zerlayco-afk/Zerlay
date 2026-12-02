"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Search, SlidersHorizontal, ListTodo, CalendarClock, AlertTriangle, Inbox, CheckCircle2, Layers } from "lucide-react";
import { Button, EmptyState, Input, PageHeader, Select } from "@/components/app/ui";
import { QuickAdd, TaskCard, TaskEditor, type Option, type TaskLite } from "./TaskParts";
import { ScrollRow } from "@/components/app/ScrollRow";

const VIEWS = [
  { id: "today", label: "Today", icon: ListTodo },
  { id: "upcoming", label: "Upcoming", icon: CalendarClock },
  { id: "overdue", label: "Overdue", icon: AlertTriangle },
  { id: "nodate", label: "No date", icon: Inbox },
  { id: "completed", label: "Completed", icon: CheckCircle2 },
  { id: "all", label: "All", icon: Layers },
] as const;

export function TaskBoard({ tasks, counts, view, q, projects, categories, today }: {
  tasks: TaskLite[]; counts: Record<string, number>; view: string; q: string; projects: Option[]; categories: Option[]; today: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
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
    for (const t of filtered) {
      const k = t.status === "completed" ? "Completed" : t.due_date ? new Date(`${t.due_date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }) : "No date";
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return [...map.entries()].map(([key, items]) => ({ key, items }));
  }, [filtered, view, sort]);

  return (
    <>
      <PageHeader title="Tasks" subtitle="Organise everything in one place. Small steps, finished." actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" />New task</Button>} />

      <ScrollRow className="mb-4" role="tablist" label="Task views">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => go({ view: id })}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] transition ${view === id ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>
            <Icon className={`size-3.5 ${id === "overdue" && counts.overdue ? "text-z-pink" : ""}`} aria-hidden="true" />{label}
            <span className="rounded-full bg-fg/[0.07] px-1.5 text-[11px] tabular-nums">{counts[id] ?? 0}</span>
          </button>
        ))}
      </ScrollRow>

      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto_auto]">
        <form onSubmit={(e) => { e.preventDefault(); go({ q: search }); }} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks" aria-label="Search tasks" className="pl-9" />
        </form>
        <Button variant="secondary" className="sm:hidden" aria-expanded={showFilters} aria-controls="task-filters" onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal className="size-4" />Filters{activeFilters ? <span className="rounded-full bg-violet/20 px-1.5 text-[11px] tabular-nums text-violet-3">{activeFilters}</span> : null}
        </Button>
        <div id="task-filters" className={`${showFilters ? "grid" : "hidden"} col-span-2 grid-cols-2 gap-2 sm:contents`}>
        <Select aria-label="Filter by priority" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">Any priority</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select>
        <Select aria-label="Filter by difficulty" value={diff} onChange={(e) => setDiff(e.target.value)}><option value="">Any difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="difficult">Difficult</option></Select>
        <Select aria-label="Filter by project" value={proj} onChange={(e) => setProj(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        <Select className="col-span-2 sm:col-span-1" aria-label="Sort tasks" value={sort} onChange={(e) => setSort(e.target.value)}><option value="due">Sort: due date</option><option value="priority">Sort: priority</option><option value="newest">Sort: newest</option><option value="shortest">Sort: shortest first</option><option value="longest">Sort: longest first</option></Select>
        </div>
      </div>

      {view !== "completed" ? <div className="mb-4"><QuickAdd defaultDue={view === "today" ? today : null} placeholder={view === "today" ? "Add a task for today" : "Add a task"} /></div> : null}

      {filtered.length === 0 ? (
        <EmptyState icon={<ListTodo className="size-5" />}
          title={q ? "No tasks match your search" : view === "overdue" ? "Nothing overdue" : view === "completed" ? "No completed tasks yet" : "No tasks here yet"}
          body={q ? "Try a different word or clear the filters." : view === "overdue" ? "You’re on top of things." : "Add one small task you can finish today. Starting is the hardest part."}
          action={view === "overdue" ? <Link className="text-[13px] text-violet-3 hover:underline" href="/app/tasks?view=today">Go to Today</Link> : <Button onClick={() => setCreating(true)}><Plus className="size-4" />New task</Button>} />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.key || "all"} aria-label={g.key || "Tasks"}>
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
