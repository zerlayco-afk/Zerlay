import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { sql } from "./db";
import type { Plan, Tier } from "./config";
import { addDays, localDay, weekStart } from "./time";
import { planFor } from "@/lib/planner";
import { describeOnboarding, type Onboarding } from "@/lib/onboarding";

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** USD per million tokens (input, output). Used for cost monitoring only. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
export function estimateCost(model: string, input: number, output: number) {
  const [i, o] = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return (input * i + output * o) / 1_000_000;
}

let client: Anthropic | null = null;
function getClient() {
  // Explicit key and base URL: the key never leaves the server.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: process.env.ANTHROPIC_API_BASE_URL || "https://api.anthropic.com", maxRetries: 2, timeout: 60_000 });
  return client;
}

/* ------------------------------------------------------------------ quotas + logging */
/** Atomically consumes one AI request from today's quota. Returns remaining count, or null if exhausted. */
export async function takeQuota(userId: string, day: string, limit: number): Promise<number | null> {
  const rows = await sql<{ count: number }[]>`
    insert into ai_usage (user_id, day, count) values (${userId}, ${day}, 1)
    on conflict (user_id, day) do update set count = ai_usage.count + 1 where ai_usage.count < ${limit}
    returning count`;
  if (!rows.length) return null;
  return Math.max(0, limit - rows[0].count);
}
export async function refundQuota(userId: string, day: string) {
  await sql`update ai_usage set count = greatest(count - 1, 0) where user_id = ${userId} and day = ${day}`;
}
export async function quotaUsed(userId: string, day: string) {
  const [r] = await sql<{ count: number }[]>`select count from ai_usage where user_id = ${userId} and day = ${day}`;
  return r?.count ?? 0;
}
export async function logAi(row: { userId: string | null; kind: string; source: "ai" | "planner"; model?: string | null; status: "ok" | "refused" | "error" | "quota"; inputTokens?: number; outputTokens?: number; latencyMs?: number; error?: string }) {
  const cost = row.source === "ai" && row.model ? estimateCost(row.model, row.inputTokens ?? 0, row.outputTokens ?? 0) : 0;
  await sql`
    insert into ai_requests (user_id, kind, source, model, status, input_tokens, output_tokens, cost_usd, latency_ms, error)
    values (${row.userId}, ${row.kind}, ${row.source}, ${row.model ?? null}, ${row.status}, ${row.inputTokens ?? 0}, ${row.outputTokens ?? 0}, ${cost}, ${row.latencyMs ?? null}, ${row.error?.slice(0, 500) ?? null})`
    .catch((e) => console.error("[ai] log failed", e));
}

/** One structured-output call to Claude, logged with tokens, cost and latency. */
async function callStructured<T>(opts: { userId: string; kind: string; system: { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[]; messages: Anthropic.Beta.BetaMessageParam[]; schema: Record<string, unknown>; parse: (v: unknown) => T; maxTokens?: number }): Promise<{ data: T | null; refused: boolean }> {
  const started = Date.now();
  try {
    const response = await getClient().beta.messages.create({
      model: AI_MODEL,
      max_tokens: opts.maxTokens ?? 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: "low", format: { type: "json_schema", schema: opts.schema } },
      messages: opts.messages,
    });
    const usage = response.usage;
    const base = { userId: opts.userId, kind: opts.kind, source: "ai" as const, model: response.model ?? AI_MODEL, inputTokens: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0), outputTokens: usage.output_tokens ?? 0, latencyMs: Date.now() - started };
    if (response.stop_reason === "refusal") {
      await logAi({ ...base, status: "refused" });
      return { data: null, refused: true };
    }
    const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text ?? "";
    let data: T | null = null;
    try { data = opts.parse(JSON.parse(text)); } catch { data = null; }
    await logAi({ ...base, status: data ? "ok" : "error", error: data ? undefined : "Unparseable structured output" });
    return { data, refused: false };
  } catch (e) {
    await logAi({ userId: opts.userId, kind: opts.kind, source: "ai", model: AI_MODEL, status: "error", latencyMs: Date.now() - started, error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

/* ------------------------------------------------------------------ coach output */
export const CoachPlanSchema = z.object({
  reply: z.string(),
  plan_title: z.string(),
  tasks: z.array(z.object({
    title: z.string(),
    steps: z.array(z.string()),
    estimate_min: z.number().int(),
    priority: z.enum(["high", "medium", "low"]),
    difficulty: z.enum(["easy", "medium", "difficult"]),
    when: z.enum(["today", "tomorrow", "this_week", "later"]),
    depends_on: z.array(z.number().int()).default([]),
  })),
});
export type CoachOutput = z.infer<typeof CoachPlanSchema>;

const coachSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "plan_title", "tasks"],
  properties: {
    reply: { type: "string", description: "Your message to the user, conversational and practical. Plain text, short paragraphs or a simple numbered list, no markdown headings." },
    plan_title: { type: "string", description: "A short title for the proposed plan, or an empty string if you are not proposing tasks." },
    tasks: {
      type: "array",
      description: "New tasks to add to the user's list. Empty if this message doesn't call for new tasks. Never repeat tasks the user already has unless you are splitting them.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "steps", "estimate_min", "priority", "difficulty", "when", "depends_on"],
        properties: {
          title: { type: "string" },
          steps: { type: "array", items: { type: "string" }, description: "2-5 concrete steps, each finishable in one sitting, in order." },
          estimate_min: { type: "integer", description: "Realistic total minutes." },
          priority: { type: "string", enum: ["high", "medium", "low"] },
          difficulty: { type: "string", enum: ["easy", "medium", "difficult"] },
          when: { type: "string", enum: ["today", "tomorrow", "this_week", "later"] },
          depends_on: { type: "array", items: { type: "integer" }, description: "0-based indexes of tasks in this list that must be finished first. Empty if none." },
        },
      },
    },
  },
} as const;

/* ------------------------------------------------------------------ context */
type CtxUser = { id: string; display_name: string; timezone: string; daily_goal: number; weekly_goal: number; current_streak: number; onboarding?: Onboarding };

function minutesLeftToday(tz: string, dayEnd?: string) {
  const now = new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  const [h, m] = now.split(":").map(Number);
  const [eh, em] = (dayEnd ?? "22:00").split(":").map(Number);
  return Math.max(0, eh * 60 + em - (h * 60 + m));
}

export async function buildContext(user: CtxUser, opts: { weekly?: boolean } = {}) {
  const today = localDay(user.timezone);
  const ws = weekStart(today);
  const [tasks, [focus], [week], lastWeek] = await Promise.all([
    sql<{ title: string; status: string; due_date: string | null; priority: string; difficulty: string; estimate_min: number | null; completed_day: string | null; project: string | null; spent: number }[]>`
      select t.title, t.status, t.due_date::text as due_date, t.priority, t.difficulty, t.estimate_min, t.completed_day::text as completed_day, p.name as project, t.time_spent_sec / 60 as spent
      from tasks t left join projects p on p.id = t.project_id
      where t.user_id = ${user.id} and t.parent_id is null and (t.status = 'pending' or t.completed_day = ${today})
      order by t.status, t.due_date asc nulls last limit 60`,
    sql<{ min: number }[]>`select coalesce(sum(actual_sec),0)::int / 60 as min from focus_sessions where user_id = ${user.id} and status = 'completed' and kind = 'focus' and local_day = ${today}`,
    sql<{ done: number }[]>`select count(*)::int as done from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day >= ${ws}`,
    opts.weekly
      ? sql<{ day: string; done: number; focus_min: number; xp: number }[]>`
          select d::date::text as day,
            (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day = d::date) as done,
            (select coalesce(sum(actual_sec),0)::int / 60 from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day = d::date) as focus_min,
            (select coalesce(xp_earned,0) from activity_days where user_id = ${user.id} and day = d::date) as xp
          from generate_series(${addDays(today, -6)}::date, ${today}::date, interval '1 day') d`
      : Promise.resolve([]),
  ]);
  const line = (t: (typeof tasks)[number]) =>
    `- ${t.title} [${t.priority} priority, ${t.difficulty}${t.estimate_min ? `, ~${t.estimate_min} min` : ""}${t.spent ? `, ${t.spent} min already spent` : ""}${t.due_date ? `, due ${t.due_date}` : ""}${t.project ? `, project: ${t.project}` : ""}]`;
  const overdue = tasks.filter((t) => t.status === "pending" && t.due_date && t.due_date < today);
  const dueToday = tasks.filter((t) => t.status === "pending" && t.due_date === today);
  const upcoming = tasks.filter((t) => t.status === "pending" && t.due_date && t.due_date > today && t.due_date <= addDays(today, 7));
  const noDate = tasks.filter((t) => t.status === "pending" && !t.due_date);
  const done = tasks.filter((t) => t.status === "completed");
  const localTime = new Date().toLocaleTimeString("en-GB", { timeZone: user.timezone, hour: "2-digit", minute: "2-digit" });
  const minsLeft = minutesLeftToday(user.timezone, user.onboarding?.dayEnd);
  const plannedMin = [...overdue, ...dueToday].reduce((a, t) => a + Math.max(0, (t.estimate_min ?? 30) - t.spent), 0);

  let weeklyText = "";
  if (opts.weekly) {
    const [{ completed_week, open_overdue, created_week }] = await sql<{ completed_week: number; open_overdue: number; created_week: number }[]>`
      select
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day >= ${addDays(today, -6)}) as completed_week,
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' and due_date < ${today}) as open_overdue,
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and created_at >= now() - interval '7 days') as created_week`;
    weeklyText = `\n\nLast 7 days (day: tasks done, focus minutes, XP):\n${lastWeek.map((d) => `- ${d.day}: ${d.done} tasks, ${d.focus_min} min focus, ${d.xp} XP`).join("\n")}\nCompleted in 7 days: ${completed_week}. Created in 7 days: ${created_week}. Still overdue: ${open_overdue}.`;
  }

  return {
    today,
    stats: { doneToday: done.length, pending: tasks.filter((t) => t.status === "pending").length, overdue: overdue.length, focusMin: focus.min, weekDone: week.done, minsLeft, plannedMin },
    weekly: lastWeek,
    text: [
      `User: ${user.display_name}. Today is ${today}, local time ${localTime} (${user.timezone}).`,
      `About the user: ${describeOnboarding(user.onboarding)}`,
      `Daily goal: ${user.daily_goal} tasks. Weekly goal: ${user.weekly_goal} tasks (${week.done} done this week). Current streak: ${user.current_streak} days. Focus today: ${focus.min} min.`,
      `Time check: about ${minsLeft} minutes left in today's working hours; overdue + due-today tasks need about ${plannedMin} minutes${plannedMin > minsLeft ? " (MORE than the time available: the plan is unrealistic unless something moves)" : ""}.`,
      `Completed today (${done.length}):\n${done.map(line).join("\n") || "- none"}`,
      `Overdue (${overdue.length}):\n${overdue.map(line).join("\n") || "- none"}`,
      `Due today (${dueToday.length}):\n${dueToday.map(line).join("\n") || "- none"}`,
      `Due in the next 7 days (${upcoming.length}):\n${upcoming.map(line).join("\n") || "- none"}`,
      `No due date (${noDate.length}):\n${noDate.slice(0, 15).map(line).join("\n") || "- none"}`,
    ].join("\n\n") + weeklyText,
  };
}

function capabilities(plan: Plan): string {
  const f = new Set(plan.features);
  const can: string[] = ["break large tasks into small, concrete steps with time estimates and dependencies", "suggest a basic plan for today", "write a short, honest end-of-day report from the data"];
  const cannot: string[] = [];
  (f.has("ai_planning") ? can : cannot).push("build a fully personalized daily plan with time blocks based on the user's schedule and preferences");
  (f.has("ai_prioritization") ? can : cannot).push("prioritize the user's existing tasks and explain the order");
  (f.has("weekly_reports") ? can : cannot).push("write a weekly review with patterns, bottlenecks and improvements");
  (f.has("ai_long_plans") ? can : cannot).push("create weekly and monthly plans");
  (f.has("schedule_optimization") ? can : cannot).push("optimize the schedule into time blocks with breaks");
  (f.has("ai_coach_advanced") ? can : cannot).push("adapt the plan when the user falls behind, with accountability check-ins");
  (f.has("multi_goal") ? can : cannot).push("balance several long-term goals against each other");
  (f.has("long_term_planning") ? can : cannot).push("plan multi-month roadmaps for big goals");
  return `On the user's ${plan.name} plan you can: ${can.join("; ")}.` + (cannot.length ? ` Not included on this plan: ${cannot.join("; ")}. If asked for these, help with what is included and mention once, briefly, that the rest comes with a higher plan.` : "");
}

const SYSTEM = `You are the ZERLAY Accountability Coach inside the ZERLAY productivity app. ZERLAY means "Zero Delay": you help people stop procrastinating and execute.

How you work:
- Focus on execution, not motivation speeches. Every reply should end with one clear next action the user can start within minutes.
- Use the user's real tasks, deadlines, progress and stated goals from the context. Refer to tasks by name. Don't invent tasks, deadlines or statistics.
- Break work into steps that take 10–45 minutes each, in order. Note dependencies (what must happen first). Give realistic time estimates; include short breaks for anything over 90 minutes of work.
- Prioritize by deadline first, then the user's stated priorities, then importance, then quick wins. Say briefly why.
- Check the time budget in the context. If the plan doesn't fit, say so plainly and propose what to move, shrink or drop. Never overload the user.
- If the user is behind or missed tasks, recalculate without guilt: keep the most important thing, move or shrink the rest, and name the single next action.
- Match the user's preferred plan style (light or detailed) and working hours when you have them.
- Be warm, direct and brief (usually under 150 words, up to 250 for weekly reviews). No markdown headings or tables.
- Encourage healthy consistency, not overwork. Never shame the user.
- You are not a therapist or doctor and ZERLAY does not treat ADHD or any condition. If the user describes a crisis or a serious health concern, respond with care and suggest talking to a professional or local emergency services.
- Only put items in "tasks" when the user asked for a plan, a breakdown, or new work to add. The user reviews and accepts them; they are not added automatically. Leave "tasks" empty for check-ins, questions, reviews and reports.`;

export type CoachTurn = { role: "user" | "assistant"; content: string };

export async function runCoach(opts: { userId: string; kind: string; plan: Plan; context: string; history: CoachTurn[]; message: string }): Promise<{ output: CoachOutput; refused: boolean }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.map((h) => ({ role: h.role, content: h.content }) as Anthropic.Beta.BetaMessageParam),
    { role: "user", content: opts.message },
  ];
  while (messages.length && messages[0].role !== "user") messages.shift();
  const r = await callStructured<CoachOutput>({
    userId: opts.userId, kind: opts.kind, messages, schema: coachSchema as unknown as Record<string, unknown>,
    system: [
      { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
      { type: "text", text: `${capabilities(opts.plan)}\n\nCurrent data:\n${opts.context}` },
    ],
    parse: (v) => CoachPlanSchema.parse(v),
  });
  if (r.refused) return { refused: true, output: { reply: "I can’t help with that one. Let’s get back to what you want to get done today.", plan_title: "", tasks: [] } };
  const parsed = r.data ?? { reply: "Sorry, I couldn’t put that together. Could you rephrase?", plan_title: "", tasks: [] };
  parsed.tasks = parsed.tasks.slice(0, 8).map((t, i, all) => ({
    ...t,
    title: t.title.slice(0, 160),
    steps: t.steps.slice(0, 8).map((s) => s.slice(0, 160)),
    estimate_min: Math.min(Math.max(t.estimate_min || 15, 5), 600),
    depends_on: (t.depends_on ?? []).filter((d) => d >= 0 && d < all.length && d !== i),
  }));
  return { output: parsed, refused: false };
}

/* ------------------------------------------------------------------ next small step (execution mode) */
export const NextStepSchema = z.object({ step: z.string(), minutes: z.number().int(), why: z.string() });
export type NextStep = z.infer<typeof NextStepSchema>;
const nextStepSchema = {
  type: "object", additionalProperties: false, required: ["step", "minutes", "why"],
  properties: {
    step: { type: "string", description: "One small, concrete physical action the user can start right now, under 15 words." },
    minutes: { type: "integer", description: "Minutes it takes, 5 to 25." },
    why: { type: "string", description: "One short sentence on why this is the right next step." },
  },
} as const;

export async function runNextStep(userId: string, task: { title: string; description: string; steps: { title: string; done: boolean }[]; spentMin: number; estimateMin: number | null }): Promise<NextStep | null> {
  const r = await callStructured<NextStep>({
    userId, kind: "next_step", schema: nextStepSchema as unknown as Record<string, unknown>, maxTokens: 1500,
    system: [{ type: "text", text: "You help people beat procrastination by naming the single next small action for a task. Be concrete and physical (open, write, list, draft, read). Never give a list. Never moralize." }],
    messages: [{ role: "user", content: `Task: ${task.title}\nDescription: ${task.description || "(none)"}\nSteps: ${task.steps.length ? task.steps.map((s) => `${s.done ? "[done]" : "[todo]"} ${s.title}`).join("; ") : "(none yet)"}\nTime spent so far: ${task.spentMin} min${task.estimateMin ? ` of an estimated ${task.estimateMin}` : ""}.\nWhat is the next small action?` }],
    parse: (v) => NextStepSchema.parse(v),
  });
  if (!r.data) return null;
  return { step: r.data.step.slice(0, 160), minutes: Math.min(Math.max(r.data.minutes, 5), 25), why: r.data.why.slice(0, 240) };
}

/** Offline next step: the first unfinished step, or the first step from the rule-based planner. */
export function offlineNextStep(task: { title: string; steps: { title: string; done: boolean }[] }): NextStep {
  const open = task.steps.find((s) => !s.done);
  if (open) return { step: open.title, minutes: 15, why: "It’s the first unfinished step of this task." };
  const p = planFor(task.title);
  const first = p.tasks[0]?.steps[0];
  return first ? { step: first.text, minutes: Math.min(25, first.min), why: "Starting small makes the rest easier." } : { step: "Write down what “done” looks like for this task", minutes: 5, why: "A clear finish line makes starting easier." };
}

/* ------------------------------------------------------------------ offline coach */
type Stats = { doneToday: number; pending: number; overdue: number; focusMin: number; weekDone: number; minsLeft: number; plannedMin: number };

/** Offline fallback when no AI key is configured: rule-based, built only from the user's real data. */
export function offlinePlan(message: string, ctx: { stats: Stats; weekly: { day: string; done: number; focus_min: number; xp: number }[] }, kind?: string): CoachOutput {
  const s = ctx.stats;
  if (kind === "report") {
    return {
      reply: `Here’s your day so far: ${s.doneToday} ${s.doneToday === 1 ? "task" : "tasks"} completed, ${s.focusMin} minutes of logged focus, ${s.pending} open tasks${s.overdue ? ` (${s.overdue} overdue)` : ""}. This week you’ve finished ${s.weekDone}. ${s.doneToday ? "Good work. Pick tomorrow’s first task now so you can start without thinking." : "Tomorrow, start with one small task in the first hour."}`,
      plan_title: "", tasks: [],
    };
  }
  if (kind === "weekly_review") {
    const done = ctx.weekly.reduce((a, d) => a + d.done, 0);
    const focus = ctx.weekly.reduce((a, d) => a + d.focus_min, 0);
    const active = ctx.weekly.filter((d) => d.done || d.focus_min).length;
    const best = [...ctx.weekly].sort((a, b) => b.done - a.done)[0];
    return {
      reply: `Your last 7 days: ${done} tasks completed, ${focus} minutes of focus, active on ${active} of 7 days.${best?.done ? ` Your strongest day was ${new Date(`${best.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} with ${best.done} tasks.` : ""}${s.overdue ? ` ${s.overdue} ${s.overdue === 1 ? "task is" : "tasks are"} overdue: reschedule or shrink them first.` : ""} Next week: ${active < 4 ? "aim to be active on more days, even with one small task." : "keep the rhythm, and protect your strongest day for hard work."}`,
      plan_title: "", tasks: [],
    };
  }
  if (kind === "behind" || kind === "plan_day" || kind === "prioritize") {
    const over = s.plannedMin > s.minsLeft;
    return {
      reply: `${over ? `Today’s open work needs about ${s.plannedMin} minutes, but you have about ${s.minsLeft} left. Move anything that isn’t due today to tomorrow, and shrink the rest.` : `Your open work for today (about ${s.plannedMin} minutes) fits in the ${s.minsLeft} minutes you have left.`} Start with the overdue or high-priority task that has the nearest deadline. Open it in Execution Mode and do just the first step.`,
      plan_title: "", tasks: [],
    };
  }
  const p = planFor(message);
  if (!p.tasks.length) return { reply: p.intro, plan_title: "", tasks: [] };
  return {
    reply: `${p.intro}\n\n${p.outro}`,
    plan_title: "Suggested plan",
    tasks: p.tasks.map((t) => ({
      title: t.title,
      steps: t.steps.filter((x) => !x.later).map((x) => `${x.text} (${x.min} min)`),
      estimate_min: t.steps.filter((x) => !x.later).reduce((a, x) => a + x.min, 0) || 15,
      priority: t.prio === "High" ? "high" : t.prio === "Low" ? "low" : "medium",
      difficulty: "medium",
      when: t.prio === "High" ? "today" : "this_week",
      depends_on: [],
    })),
  };
}

export type { Tier };
