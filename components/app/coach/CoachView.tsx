"use client";

import { LaterInline } from "@/components/later/LaterInline";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { SendHorizontal, Sparkles, Lock, CalendarDays, ListOrdered, CalendarRange, LifeBuoy, FileText, Check, Clock3, Trash2, Info, ChartNoAxesColumn, CornerDownRight, Palette, ClipboardList, Megaphone, BookCheck, ListPlus, Pencil, CalendarArrowUp, CircleCheck, ListChecks, FolderPlus, FolderCheck, Languages, Target, Timer, Bell, Shield, Play, Layers, GraduationCap, NotebookPen, Snowflake, Coins, Trophy, Users, LayoutTemplate } from "lucide-react";
import { Button, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { acceptCoachPlan, applyCoachAction, clearCoachHistory, sendCoachMessage, type CoachMessage } from "@/lib/actions/coach";
import type { CoachAction } from "@/lib/server/ai";
import { stepParts } from "@/lib/coach-actions";
import { ScrollRow } from "@/components/app/ScrollRow";

const QUICK = [
  { id: "plan_day", icon: CalendarDays, feature: null },
  { id: "prioritize", icon: ListOrdered, feature: "ai_prioritization" },
  { id: "plan_week", icon: CalendarRange, feature: "ai_long_plans" },
  { id: "behind", icon: LifeBuoy, feature: "ai_coach_advanced" },
  { id: "report", icon: FileText, feature: null },
  { id: "weekly_review", icon: ChartNoAxesColumn, feature: "weekly_reports" },
] as const;

const ACTION_ICON: Record<CoachAction["type"], typeof Palette> = {
  create_task: ListPlus, update_task: Pencil, move_task: CalendarArrowUp, complete_task: CircleCheck, delete_task: Trash2, add_step: ListChecks,
  create_project: FolderPlus, complete_project: FolderCheck,
  set_theme: Palette, set_language: Languages, set_goals: Target, set_focus_timer: Timer, set_notifications: Bell, set_privacy: Lock,
  start_focus: Play, shield_sites: Shield,
  create_test: BookCheck, create_deck: Layers, delete_deck: Trash2, create_exam: GraduationCap, create_notes: NotebookPen,
  buy_streak_freeze: Snowflake, place_focus_bet: Coins, join_challenge: Trophy,
  class_assignment: ClipboardList, class_announcement: Megaphone, create_class: Users, apply_class_template: LayoutTemplate,
};
const DANGER = new Set<CoachAction["type"]>(["delete_task", "delete_deck"]);

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" ? v : 0);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").join(", ") : "");

/** One change the coach proposed. Nothing happens until the user presses Apply. */
function ActionCard({ a, done, className, label, onApply }: { a: CoachAction; done: boolean; className: string; label: string; onApply: () => Promise<void> }) {
  const t = useTranslations("coach.act");
  const [busy, setBusy] = useState(false);
  const Icon = ACTION_ICON[a.type] ?? Sparkles;
  const g: Args = a.args ?? {};
  const item = label || t("item");
  const due = a.due_date ? t("due", { date: a.due_date }) : "";
  const mins = (v: unknown) => (num(v) ? t("min", { n: num(v) }) : "");
  let title = "";
  let detail = "";
  switch (a.type) {
    case "set_theme": title = t(`theme.${str(g.theme) || a.theme || "dark"}`); break;
    case "create_test": title = a.class_id ? t("testFor", { topic: a.topic, cls: className }) : t("test", { topic: a.topic }); detail = [t("questions", { n: a.count }), t(`diff.${a.difficulty || "medium"}`), due].filter(Boolean).join(" · "); break;
    case "class_assignment": title = t(a.kind === "homework" ? "homework" : "task", { title: a.title, cls: className }); detail = [a.instructions, due].filter(Boolean).join(" · "); break;
    case "class_announcement": title = t("announce", { cls: className }); detail = a.body; break;
    case "create_task": title = t("createTask", { title: str(g.title) }); detail = [str(g.due) && t("due", { date: str(g.due) }), mins(g.minutes)].filter(Boolean).join(" · "); break;
    case "update_task": title = t("updateTask", { item }); detail = [str(g.title) && `→ ${str(g.title)}`, str(g.due) && t("due", { date: str(g.due) }), mins(g.minutes)].filter(Boolean).join(" · "); break;
    case "move_task": title = t("moveTask", { item, date: str(g.date) }); break;
    case "complete_task": title = t("completeTask", { item }); break;
    case "delete_task": title = t("deleteTask", { item }); break;
    case "add_step": title = t("addStep", { item, title: str(g.title) }); detail = mins(g.minutes); break;
    case "create_project": title = t("createProject", { name: str(g.name) }); break;
    case "complete_project": title = t("completeProject", { item }); break;
    case "set_language": title = t("language", { lang: t(`lang.${str(g.locale) || "en"}`) }); break;
    case "set_goals": title = t("goals"); detail = [num(g.daily) && t("goalDaily", { n: num(g.daily) }), num(g.weekly) && t("goalWeekly", { n: num(g.weekly) })].filter(Boolean).join(" · "); break;
    case "set_focus_timer": title = t("focusTimer", { n: num(g.focus) }); detail = [num(g.short) && t("shortBreak", { n: num(g.short) }), num(g.long) && t("longBreak", { n: num(g.long) })].filter(Boolean).join(" · "); break;
    case "set_notifications": title = t(g.on ? "notifOn" : "notifOff"); break;
    case "set_privacy": title = t("privacy"); detail = [g.public !== undefined && t(g.public ? "profilePublic" : "profilePrivate"), g.activity !== undefined && t(g.activity ? "activityOn" : "activityOff")].filter(Boolean).join(" · "); break;
    case "start_focus": title = label ? t("focusOn", { n: num(g.minutes), item: label }) : t("focus", { n: num(g.minutes) }); break;
    case "shield_sites": title = t("shield"); detail = [list(g.add) && t("block", { sites: list(g.add) }), list(g.remove) && t("unblock", { sites: list(g.remove) }), g.enabled !== undefined && t(g.enabled ? "shieldOn" : "shieldOff")].filter(Boolean).join(" · "); break;
    case "create_deck": title = t("createDeck", { title: str(g.title) }); detail = t("cards", { n: Array.isArray(g.cards) ? g.cards.length : 0 }); break;
    case "delete_deck": title = t("deleteDeck", { item }); break;
    case "create_exam": title = t("createExam", { title: str(g.title), date: str(g.date) }); detail = [list(g.topics), num(g.minutes_per_day) && t("perDay", { n: num(g.minutes_per_day) })].filter(Boolean).join(" · "); break;
    case "create_notes": title = t("createNotes", { title: str(g.title) || t("untitled") }); break;
    case "buy_streak_freeze": title = t("freeze"); break;
    case "place_focus_bet": title = t("bet", { stake: num(g.stake), target: num(g.target) }); break;
    case "join_challenge": title = t("joinChallenge", { item }); break;
    case "create_class": title = t("createClass", { name: str(g.name) }); detail = str(g.subject); break;
    case "apply_class_template": title = t("template", { item, cls: className }); break;
  }
  const danger = DANGER.has(a.type);
  const run = async () => {
    if (danger && !window.confirm(t("confirmDelete", { item }))) return;
    setBusy(true); await onApply(); setBusy(false);
  };
  return (
    <li className={`flex flex-wrap items-start gap-2.5 rounded-xl border p-3 ${danger ? "border-z-pink/40 bg-z-pink/[0.06]" : "border-line bg-ink-850"}`}>
      <Icon className={`mt-0.5 size-4 shrink-0 ${danger ? "text-z-pink" : "text-violet-3"}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium text-fg [overflow-wrap:anywhere]">{title}</span>
        {detail ? <span className="mt-0.5 block whitespace-pre-wrap text-[13px] text-muted [overflow-wrap:anywhere]">{detail}</span> : null}
      </span>
      {done ? <span className="inline-flex items-center gap-1 text-[12.5px] text-z-green"><Check className="size-3.5" />{t("done")}</span>
        : <Button size="sm" variant={danger ? "danger" : undefined} loading={busy} onClick={run}>{danger ? t("delete") : t("apply")}</Button>}
    </li>
  );
}

function Bubble({ m, onAccept, onApply, classNames }: { m: CoachMessage; onAccept: (id: string, idx: number[]) => Promise<boolean>; onApply: (id: string, i: number) => Promise<void>; classNames: Record<string, string> }) {
  const [sel, setSel] = useState<number[]>(() => m.plan?.tasks.map((_, i) => i) ?? []);
  const [busy, setBusy] = useState(false);
  const t = useTranslations("coach");
  if (m.role === "user") {
    return <div className="flex justify-end"><p className="max-w-[min(85%,64ch)] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-gradient-to-br from-violet-2 to-violet px-4 py-2.5 text-[14.5px] text-on-accent">{m.content}</p></div>;
  }
  return (
    <div className="flex gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-violet-2 to-violet-deep">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/z-logo.svg" alt="" className="size-3.5" />
      </span>
      <div className="min-w-0 max-w-[min(90%,65ch)] flex-1">
        <div className="rounded-[20px] rounded-tl-md border border-line bg-ink-900 px-4 py-3 text-[14.5px] leading-relaxed text-fg-2">
          <p className="whitespace-pre-wrap">{m.content}</p>
          {m.plan?.tasks.length ? (
            <div className="mt-3 border-t border-line pt-3">
              <p className="mb-2 text-[13px] font-semibold text-fg">{m.plan.plan_title || t("suggested")}</p>
              <ul className="space-y-2">
                {m.plan.tasks.map((task, i) => (
                  <li key={i} className="rounded-xl border border-line bg-ink-850 p-3">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      {!m.accepted_at ? <input type="checkbox" checked={sel.includes(i)} onChange={(e) => setSel((s) => e.target.checked ? [...s, i] : s.filter((x) => x !== i))} className="mt-1 accent-violet" /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium text-fg">{task.title}
                          <Pill tone={task.priority === "high" ? "pink" : task.priority === "low" ? "blue" : "orange"}>{t.has(`prio.${task.priority}`) ? t(`prio.${task.priority}`) : task.priority}</Pill>
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-normal text-muted"><Clock3 className="size-3" />{t("estimate", { n: task.estimate_min, when: t.has(`when.${task.when}`) ? t(`when.${task.when}`) : task.when.replace("_", " ") })}</span>
                        </span>
                        {task.depends_on?.length ? <span className="mt-1 flex items-center gap-1 text-[12px] [text-wrap:pretty] text-z-orange"><CornerDownRight className="size-3" />{t("after", { list: task.depends_on.map((d) => m.plan!.tasks[d]?.title).filter(Boolean).join(", ") })}</span> : null}
                        {task.steps.length ? <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-[13px] text-muted">{task.steps.map(stepParts).map((s, j) => <li key={j}>{s.title}{s.minutes ? <span className="text-muted/80"> · {t("stepMin", { n: s.minutes })}</span> : null}</li>)}</ol> : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {m.accepted_at ? <p className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-z-green"><Check className="size-3.5" />{t("added")}</p> : (
                <Button size="sm" className="mt-3" disabled={!sel.length} loading={busy} onClick={async () => { setBusy(true); await onAccept(m.id, sel); setBusy(false); }}>{t("addN", { n: sel.length })}</Button>
              )}
            </div>
          ) : null}
          {m.plan?.actions?.length ? (
            <ul className="mt-3 space-y-2 border-t border-line pt-3">
              {m.plan.actions.map((a, i) => <ActionCard key={i} a={a} done={!!m.plan!.applied?.includes(i)} className={classNames[a.class_id] ?? ""} label={m.plan!.refs?.[a.ref]?.label ?? ""} onApply={() => onApply(m.id, i)} />)}
            </ul>
          ) : null}
        </div>
        <p className="mt-1 px-1 text-[11px] text-subtle" suppressHydrationWarning>{m.source === "planner" ? t("planner") : t("ai")} · {new Date(m.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</p>
      </div>
    </div>
  );
}

export function CoachView({ messages, features, used, limit, aiOn, planName, initialQ, top, classNames = {} }: {
  messages: CoachMessage[]; features: string[]; used: number; limit: number; aiOn: boolean; planName: string; initialQ: string; top?: ReactNode; classNames?: Record<string, string>;
}) {
  const [text, setText] = useState(initialQ);
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const { toast } = useFeedback();
  const t = useTranslations("coach");
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length, optimistic]);
  useEffect(() => { if (initialQ) inputRef.current?.focus(); }, [initialQ]);

  const send = (payload: { message?: string; quick?: string }, label: string) => {
    setOptimistic(label);
    start(async () => {
      const r = await sendCoachMessage(payload);
      setOptimistic(null);
      if (!r.ok) { toast("error", r.error); if (payload.message) setText(payload.message); return; }
      router.refresh();
    });
  };
  const submit = (e: FormEvent) => { e.preventDefault(); const msg = text.trim(); if (!msg || pending) return; setText(""); send({ message: msg }, msg); };
  const accept = async (id: string, idx: number[]) => {
    const r = await acceptCoachPlan(id, idx);
    if (!r.ok) { toast("error", r.error); return false; }
    toast("success", t("addedToast", { n: r.data.created }), t("addedHint"));
    router.refresh();
    return true;
  };
  const apply = async (id: string, i: number) => {
    const r = await applyCoachAction(id, i);
    if (!r.ok) { toast("error", r.error); return; }
    const link = r.data.classId ? `/app/classes/${r.data.classId}` : r.data.testId ? `/app/study/tests/${r.data.testId}` : r.data.href ?? null;
    toast("success", t(`act.ok.${r.data.type}`));
    if (link) router.push(link); else router.refresh();
  };

  return (
    <div className="flex h-[calc(100dvh-192px-var(--banner-h,0px))] min-h-[520px] flex-col lg:h-[calc(100dvh-130px-var(--banner-h,0px))]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <LaterInline size={52} />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{t("titleLater")}</h1>
            <p className="text-[13px] text-muted">{aiOn ? t("left", { left: Math.max(0, limit - used), limit, plan: planName }) : t("offline")}</p>
          </div>
        </div>
        {messages.length ? <Button variant="ghost" size="sm" className="-ml-3 lg:ml-0" onClick={() => start(async () => { await clearCoachHistory(); router.refresh(); })}><Trash2 className="size-3.5" />{t("clear")}</Button> : null}
      </div>
      {top}

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-ink-950/40">
        <div className="h-full space-y-4 overflow-y-auto p-4 [mask-image:linear-gradient(to_bottom,transparent,black_16px,black)] sm:p-5" aria-live="polite">
        <div className="flex gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-violet-2 to-violet-deep">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/z-logo.svg" alt="" className="size-3.5" />
          </span>
          <p className="max-w-[min(90%,65ch)] rounded-[20px] rounded-tl-md border border-violet/30 bg-violet/[0.07] px-4 py-3 text-[14.5px] text-fg-2">
            {t.rich("hello", { b: (c) => <strong className="text-fg">{c}</strong> })}
          </p>
        </div>
        {messages.map((m) => <Bubble key={m.id} m={m} onAccept={accept} onApply={apply} classNames={classNames} />)}
        {optimistic ? (
          <>
            <div className="flex justify-end"><p className="max-w-[min(85%,64ch)] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-gradient-to-br from-violet-2 to-violet px-4 py-2.5 text-[14.5px] text-on-accent opacity-80">{optimistic}</p></div>
            <div className="flex gap-2.5" role="status" aria-label={t("thinking")}>
              <span className="size-8" />
              <span className="inline-flex gap-1 rounded-[20px] rounded-tl-md border border-line bg-ink-900 px-4 py-3.5">{[0, 1, 2].map((d) => <i key={d} className="size-1.5 animate-blink rounded-full bg-violet-2" style={{ animationDelay: `${d * 0.15}s` }} />)}</span>
            </div>
          </>
        ) : null}
        <div ref={end} />
        </div>
      </div>

      <ScrollRow className="mt-3 gap-2" role="group" label={t("quick")}>
        {QUICK.map((q) => {
          const locked = q.feature && !features.includes(q.feature);
          return (
            <button key={q.id} type="button" disabled={pending} onClick={() => locked ? toast("info", t("locked", { label: t(`q.${q.id}`) }), t("lockedHint")) : send({ quick: q.id }, t(`q.${q.id}`))}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition disabled:opacity-50 ${locked ? "border-line text-subtle" : "border-line-strong text-fg-2 hover:border-violet/50 hover:text-fg"}`}>
              {locked ? <Lock className="size-3" /> : <q.icon className="size-3.5 text-violet-3" />}{t(`q.${q.id}`)}
            </button>
          );
        })}
      </ScrollRow>
      <form onSubmit={submit} className="mt-2 flex items-end gap-2">
        <label htmlFor="coach-input" className="sr-only">{t("msgL")}</label>
        <textarea ref={inputRef} id="coach-input" value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(e); } }}
          placeholder={t("ph")}
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-line-strong bg-ink-850 px-3.5 py-2.5 text-[14px] text-fg placeholder:text-subtle focus:border-violet/60 focus:outline-none focus:ring-4 focus:ring-violet/15" />
        <Button type="submit" size="lg" className="!h-11" loading={pending} disabled={!text.trim()} aria-label={t("send")}><SendHorizontal className="size-4" /></Button>
      </form>
    </div>
  );
}
