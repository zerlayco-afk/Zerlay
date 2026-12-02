"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { SendHorizontal, Sparkles, Lock, CalendarDays, ListOrdered, CalendarRange, LifeBuoy, FileText, Check, Clock3, Trash2, Info, ChartNoAxesColumn, CornerDownRight } from "lucide-react";
import { Button, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { acceptCoachPlan, clearCoachHistory, sendCoachMessage, type CoachMessage } from "@/lib/actions/coach";
import { ScrollRow } from "@/components/app/ScrollRow";

const QUICK = [
  { id: "plan_day", label: "Plan my day", icon: CalendarDays, feature: null },
  { id: "prioritize", label: "Prioritize my tasks", icon: ListOrdered, feature: "ai_prioritization" },
  { id: "plan_week", label: "Plan my week", icon: CalendarRange, feature: "ai_long_plans" },
  { id: "behind", label: "I’m falling behind", icon: LifeBuoy, feature: "ai_coach_advanced" },
  { id: "report", label: "End-of-day report", icon: FileText, feature: null },
  { id: "weekly_review", label: "Weekly review", icon: ChartNoAxesColumn, feature: "weekly_reports" },
] as const;

function Bubble({ m, onAccept }: { m: CoachMessage; onAccept: (id: string, idx: number[]) => Promise<boolean> }) {
  const [sel, setSel] = useState<number[]>(() => m.plan?.tasks.map((_, i) => i) ?? []);
  const [busy, setBusy] = useState(false);
  if (m.role === "user") {
    return <div className="flex justify-end"><p className="max-w-[min(85%,64ch)] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-gradient-to-br from-violet-2 to-violet-deep px-4 py-2.5 text-[14.5px] text-white">{m.content}</p></div>;
  }
  return (
    <div className="flex gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-violet-2 to-violet-deep">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/z-logo.svg" alt="" className="size-3.5" />
      </span>
      <div className="min-w-0 max-w-[min(90%,72ch)] flex-1">
        <div className="rounded-[20px] rounded-tl-md border border-line bg-ink-900 px-4 py-3 text-[14.5px] leading-relaxed text-fg-2">
          <p className="whitespace-pre-wrap">{m.content}</p>
          {m.plan?.tasks.length ? (
            <div className="mt-3 border-t border-line pt-3">
              <p className="mb-2 text-[13px] font-semibold text-fg">{m.plan.plan_title || "Suggested tasks"}</p>
              <ul className="space-y-2">
                {m.plan.tasks.map((t, i) => (
                  <li key={i} className="rounded-xl border border-line bg-ink-850 p-3">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      {!m.accepted_at ? <input type="checkbox" checked={sel.includes(i)} onChange={(e) => setSel((s) => e.target.checked ? [...s, i] : s.filter((x) => x !== i))} className="mt-1 accent-violet" /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium text-fg">{t.title}
                          <Pill tone={t.priority === "high" ? "pink" : t.priority === "low" ? "blue" : "orange"}>{t.priority}</Pill>
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-normal text-muted"><Clock3 className="size-3" />{t.estimate_min} min · {t.when.replace("_", " ")}</span>
                        </span>
                        {t.depends_on?.length ? <span className="mt-1 flex items-center gap-1 text-[12px] text-z-orange"><CornerDownRight className="size-3" />After: {t.depends_on.map((d) => m.plan!.tasks[d]?.title).filter(Boolean).join(", ")}</span> : null}
                        {t.steps.length ? <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-[13px] text-muted">{t.steps.map((s, j) => <li key={j}>{s}</li>)}</ol> : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {m.accepted_at ? <p className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-z-green"><Check className="size-3.5" />Added to your tasks</p> : (
                <Button size="sm" className="mt-3" disabled={!sel.length} loading={busy} onClick={async () => { setBusy(true); await onAccept(m.id, sel); setBusy(false); }}>Add {sel.length} {sel.length === 1 ? "task" : "tasks"} to my list</Button>
              )}
            </div>
          ) : null}
        </div>
        <p className="mt-1 px-1 text-[11px] text-subtle">{m.source === "planner" ? "Offline planner" : "ZERLAY AI"} · {new Date(m.created_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</p>
      </div>
    </div>
  );
}

export function CoachView({ messages, features, used, limit, aiOn, planName, initialQ }: {
  messages: CoachMessage[]; features: string[]; used: number; limit: number; aiOn: boolean; planName: string; initialQ: string;
}) {
  const [text, setText] = useState(initialQ);
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useState<string | null>(null);
  const { toast } = useFeedback();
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
  const submit = (e: FormEvent) => { e.preventDefault(); const t = text.trim(); if (!t || pending) return; setText(""); send({ message: t }, t); };
  const accept = async (id: string, idx: number[]) => {
    const r = await acceptCoachPlan(id, idx);
    if (!r.ok) { toast("error", r.error); return false; }
    toast("success", `${r.data.created} ${r.data.created === 1 ? "task" : "tasks"} added`, "Find them in Tasks, with steps as subtasks.");
    router.refresh();
    return true;
  };

  return (
    <div className="flex h-[calc(100dvh-180px-var(--banner-h,0px))] min-h-[520px] flex-col lg:h-[calc(100dvh-130px-var(--banner-h,0px))]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><Sparkles className="size-5 text-violet-3" />AI Coach</h1>
          <p className="text-[13px] text-muted">{aiOn ? `${Math.max(0, limit - used)} of ${limit} AI requests left today (${planName})` : "Offline planner: AI isn’t configured on this server yet, so replies come from built-in planning rules."}</p>
        </div>
        {messages.length ? <Button variant="ghost" size="sm" onClick={() => start(async () => { await clearCoachHistory(); router.refresh(); })}><Trash2 className="size-3.5" />Clear chat</Button> : null}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-line bg-ink-950/40 p-4 [mask-image:linear-gradient(to_bottom,transparent,black_20px,black)] sm:p-5" aria-live="polite">
        <div className="flex gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-violet-2 to-violet-deep">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/z-logo.svg" alt="" className="size-3.5" />
          </span>
          <p className="max-w-[min(90%,72ch)] rounded-[20px] rounded-tl-md border border-violet/30 bg-violet/[0.07] px-4 py-3 text-[14.5px] text-fg-2">
            <strong className="text-fg">What’s the one thing you absolutely need to accomplish today?</strong> Tell me, and I’ll help you turn it into steps you can start right now.
          </p>
        </div>
        {messages.map((m) => <Bubble key={m.id} m={m} onAccept={accept} />)}
        {optimistic ? (
          <>
            <div className="flex justify-end"><p className="max-w-[min(85%,64ch)] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-gradient-to-br from-violet-2 to-violet-deep px-4 py-2.5 text-[14.5px] text-white opacity-80">{optimistic}</p></div>
            <div className="flex gap-2.5" role="status" aria-label="Coach is thinking">
              <span className="size-8" />
              <span className="inline-flex gap-1 rounded-[20px] rounded-tl-md border border-line bg-ink-900 px-4 py-3.5">{[0, 1, 2].map((d) => <i key={d} className="size-1.5 animate-blink rounded-full bg-violet-2" style={{ animationDelay: `${d * 0.15}s` }} />)}</span>
            </div>
          </>
        ) : null}
        <div ref={end} />
      </div>

      <ScrollRow className="mt-3 gap-2" role="group" label="Quick actions">
        {QUICK.map((q) => {
          const locked = q.feature && !features.includes(q.feature);
          return (
            <button key={q.id} type="button" disabled={pending} onClick={() => locked ? toast("info", `${q.label} needs a higher plan`, "See Plans & pricing to compare.") : send({ quick: q.id }, q.label)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition disabled:opacity-50 ${locked ? "border-line text-subtle" : "border-line-strong text-fg-2 hover:border-violet/50 hover:text-fg"}`}>
              {locked ? <Lock className="size-3" /> : <q.icon className="size-3.5 text-violet-3" />}{q.label}
            </button>
          );
        })}
      </ScrollRow>
      <form onSubmit={submit} className="mt-2 flex items-end gap-2">
        <label htmlFor="coach-input" className="sr-only">Message the coach</label>
        <textarea ref={inputRef} id="coach-input" value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(e); } }}
          placeholder="What do you need to get done?"
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-line-strong bg-ink-850 px-3.5 py-2.5 text-[14px] text-fg placeholder:text-subtle focus:border-violet/60 focus:outline-none focus:ring-4 focus:ring-violet/15" />
        <Button type="submit" size="lg" className="!h-11" loading={pending} disabled={!text.trim()} aria-label="Send"><SendHorizontal className="size-4" /></Button>
      </form>
      {!aiOn ? <p className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-subtle"><Info className="size-3" />Offline mode: plans come from ZERLAY’s built-in planner.</p> : null}
    </div>
  );
}
