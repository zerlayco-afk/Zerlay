import "server-only";
import { detectPatterns, patternText } from "@/lib/coach/patterns";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ACTION_GUIDE, ACTION_TYPES, cleanActions, sizedSteps, type Refs } from "@/lib/coach-actions";
import { sql } from "./db";
import type { Plan, Tier } from "./config";
import { addDays, localDay, weekStart } from "./time";
import { planFor } from "@/lib/planner";
import { describeOnboarding, type Onboarding } from "@/lib/onboarding";
import { currentBet } from "./xpuses";
import { pickAiProvider } from "@/lib/ai-provider";

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";

export type { AiProvider } from "@/lib/ai-provider";
/** Which AI service answers (see lib/ai-provider.ts); null means the offline planner. */
export const aiProvider = () => pickAiProvider(process.env);
export const aiConfigured = () => aiProvider() !== null;
/** Gemini model names (only used when the provider is Gemini). Check Google's model list before changing. */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

/** USD per million tokens (input, output). Used for cost monitoring only. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
export function estimateCost(model: string, input: number, output: number) {
  if (model.startsWith("gemini")) return 0; // Gemini free tier: no charge (paid Gemini tiers are not tracked here)
  const [i, o] = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return (input * i + output * o) / 1_000_000;
}

let client: Anthropic | null = null;
function getClient() {
  // Explicit key and base URL: the key never leaves the server.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: process.env.ANTHROPIC_API_BASE_URL || "https://api.anthropic.com", maxRetries: 3, timeout: 60_000 });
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
export async function logAi(row: { userId: string | null; kind: string; source: "ai" | "planner" | "cache"; model?: string | null; status: "ok" | "refused" | "error" | "quota"; inputTokens?: number; outputTokens?: number; latencyMs?: number; error?: string }) {
  const cost = row.source === "ai" && row.model ? estimateCost(row.model, row.inputTokens ?? 0, row.outputTokens ?? 0) : 0;
  await sql`
    insert into ai_requests (user_id, kind, source, model, status, input_tokens, output_tokens, cost_usd, latency_ms, error)
    values (${row.userId}, ${row.kind}, ${row.source}, ${row.model ?? null}, ${row.status}, ${row.inputTokens ?? 0}, ${row.outputTokens ?? 0}, ${cost}, ${row.latencyMs ?? null}, ${row.error?.slice(0, 500) ?? null})`
    .catch((e) => console.error("[ai] log failed", e));
}

/** Hash of everything that decides the answer. The user id is part of it, so a cached answer is never shared between users. */
export function aiCacheKey(parts: { userId: string; kind: string; model: string; system: unknown; messages: unknown; schema: unknown }) {
  return createHash("sha256").update(JSON.stringify([parts.userId, parts.kind, parts.model, parts.system, parts.messages, parts.schema])).digest("hex");
}

/**
 * One structured-output call to Claude, logged with tokens, cost and latency. The SDK retries 429, 5xx and
 * connection errors up to 3 times with exponential backoff. With `cache: true`, an identical request from the same user
 * in the last 24 hours returns the stored answer without a model call (logged as a cache hit, no cost).
 */
type ModelAnswer = { text: string; refused: boolean; model: string; inputTokens: number; outputTokens: number };
type StructuredOpts = { system: { type: "text"; text: string }[]; messages: Anthropic.Beta.BetaMessageParam[]; schema: Record<string, unknown>; maxTokens?: number; effort?: "low" | "medium" | "high" };

async function askAnthropic(model: string, opts: StructuredOpts): Promise<ModelAnswer> {
  const response = await getClient().beta.messages.create({
    model,
    max_tokens: opts.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    output_config: { effort: opts.effort ?? "low", format: { type: "json_schema", schema: opts.schema } },
    messages: opts.messages,
  });
  const usage = response.usage;
  return {
    text: response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text ?? "",
    refused: response.stop_reason === "refusal",
    model: response.model ?? model,
    inputTokens: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
    outputTokens: usage.output_tokens ?? 0,
  };
}

/** Anthropic-style message content → Gemini parts (text, and PDFs sent as base64 documents). */
function geminiParts(content: Anthropic.Beta.BetaMessageParam["content"]) {
  if (typeof content === "string") return [{ text: content }];
  const parts: Record<string, unknown>[] = [];
  for (const b of content as unknown as Record<string, unknown>[]) {
    if (b.type === "text" && typeof b.text === "string") parts.push({ text: b.text });
    const src = b.source as { type?: string; media_type?: string; data?: string } | undefined;
    if ((b.type === "document" || b.type === "image") && src?.type === "base64" && src.data) parts.push({ inlineData: { mimeType: src.media_type, data: src.data } });
  }
  return parts.length ? parts : [{ text: "" }];
}

/**
 * Gemini HTTP errors as the Anthropic SDK's error classes, so the coach and study actions show the same friendly
 * messages for both services (busy → RateLimitError, bad key → AuthenticationError, anything else → APIError).
 */
function geminiError(status: number, raw: string) {
  let body: unknown;
  try { body = JSON.parse(raw); } catch { body = undefined; }
  const badKey = status === 401 || status === 403 || raw.includes("API_KEY_INVALID");
  return Anthropic.APIError.generate(badKey ? 401 : status, body as object | undefined, `Gemini ${status}: ${raw.slice(0, 200)}`, new Headers());
}

const GEMINI_BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

/** One Gemini generateContent call with JSON output. Retries 429 and 5xx up to 3 times with backoff. */
async function askGemini(model: string, opts: StructuredOpts): Promise<ModelAnswer> {
  const base = (process.env.GEMINI_API_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
  const body = {
    systemInstruction: { parts: opts.system.map((s) => ({ text: s.text })) },
    contents: opts.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: geminiParts(m.content) })),
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: opts.schema, maxOutputTokens: opts.maxTokens ?? 8000 },
  };
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      throw new Anthropic.APIConnectionError({ message: `Gemini connection failed: ${e instanceof Error ? e.message : String(e)}` });
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await res.text().catch(() => "");
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw geminiError(res.status, await res.text().catch(() => ""));
    const j = await res.json() as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      modelVersion?: string;
    };
    const c = j.candidates?.[0];
    const text = (c?.content?.parts ?? []).filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("");
    const u = j.usageMetadata ?? {};
    return {
      text,
      refused: !!j.promptFeedback?.blockReason || (!text && GEMINI_BLOCKED.has(c?.finishReason ?? "")),
      model: j.modelVersion ?? model,
      inputTokens: u.promptTokenCount ?? 0,
      outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    };
  }
}

export async function callStructured<T>(opts: { userId: string; kind: string; model?: string; system: { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[]; messages: Anthropic.Beta.BetaMessageParam[]; schema: Record<string, unknown>; parse: (v: unknown) => T; maxTokens?: number; effort?: "low" | "medium" | "high"; cache?: boolean }): Promise<{ data: T | null; refused: boolean; cached?: boolean }> {
  const started = Date.now();
  // Model names differ per service: Claude names go to Anthropic, Gemini names to Google.
  const model = aiProvider() === "gemini" ? (opts.model === AI_MODEL_FAST && process.env.GEMINI_MODEL_FAST ? process.env.GEMINI_MODEL_FAST : GEMINI_MODEL) : opts.model ?? AI_MODEL;
  const key = opts.cache ? aiCacheKey({ userId: opts.userId, kind: opts.kind, model, system: opts.system, messages: opts.messages, schema: opts.schema }) : null;
  if (key) {
    const [hit] = await sql<{ value: unknown }[]>`select value from ai_cache where key = ${key} and created_at > now() - interval '24 hours'`.catch(() => []);
    if (hit) {
      let data: T | null = null;
      try { data = opts.parse(hit.value); } catch { data = null; }
      if (data) {
        await logAi({ userId: opts.userId, kind: opts.kind, source: "cache", model, status: "ok", latencyMs: Date.now() - started });
        return { data, refused: false, cached: true };
      }
    }
  }
  try {
    const answer = aiProvider() === "gemini" ? await askGemini(model, opts) : await askAnthropic(model, opts);
    const base = { userId: opts.userId, kind: opts.kind, source: "ai" as const, model: answer.model, inputTokens: answer.inputTokens, outputTokens: answer.outputTokens, latencyMs: Date.now() - started };
    if (answer.refused) {
      await logAi({ ...base, status: "refused" });
      return { data: null, refused: true };
    }
    const text = answer.text;
    let data: T | null = null;
    try { data = opts.parse(JSON.parse(text)); } catch (e) {
      data = null;
      // Only where the answer broke the schema (paths and codes), never the answer itself.
      const issues = (e as { issues?: { path: PropertyKey[]; code: string }[] }).issues;
      console.error("[ai] unparseable output", opts.kind, issues ? issues.slice(0, 5).map((i) => `${i.path.join(".")}:${i.code}`).join(", ") : e instanceof Error ? e.message.slice(0, 120) : "");
    }
    await logAi({ ...base, status: data ? "ok" : "error", error: data ? undefined : "Unparseable structured output" });
    if (key && data) {
      await sql`insert into ai_cache (key, user_id, kind, value) values (${key}, ${opts.userId}, ${opts.kind}, ${sql.json(JSON.parse(text))})
                on conflict (key) do update set value = excluded.value, created_at = now()`.catch((e) => console.error("[ai] cache write failed", e));
      if (Math.random() < 0.05) await sql`delete from ai_cache where created_at < now() - interval '24 hours'`.catch(() => undefined);
    }
    return { data, refused: false };
  } catch (e) {
    await logAi({ userId: opts.userId, kind: opts.kind, source: "ai", model, status: "error", latencyMs: Date.now() - started, error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

/* ------------------------------------------------------------------ coach output */
export const CoachPlanSchema = z.object({
  reply: z.string(),
  plan_title: z.string(),
  tasks: z.array(z.object({
    title: z.string(),
    // Steps are { title, minutes } (the coach picks the time of each); plans saved before that have plain strings.
    steps: z.array(z.union([z.string(), z.object({ title: z.string(), minutes: z.number().int().catch(0) })])),
    estimate_min: z.number().int(),
    priority: z.enum(["high", "medium", "low"]),
    difficulty: z.enum(["easy", "medium", "difficult"]),
    when: z.enum(["today", "tomorrow", "this_week", "later"]),
    depends_on: z.array(z.number().int()).default([]),
  })),
  // Changes the coach proposes elsewhere in the app. Nothing happens until the user presses "Apply" on each one.
  actions: z.array(z.object({
    type: z.enum(ACTION_TYPES),
    ref: z.string().catch(""),
    params: z.string().catch(""),
    /** Checked values (filled in by the server, see cleanActions). */
    args: z.record(z.string(), z.unknown()).optional(),
    theme: z.enum(["dark", "light", "system", ""]).catch(""),
    topic: z.string().catch(""),
    count: z.number().int().catch(10),
    difficulty: z.enum(["easy", "medium", "hard", ""]).catch(""),
    class_id: z.string().catch(""),
    kind: z.enum(["task", "homework", ""]).catch(""),
    title: z.string().catch(""),
    instructions: z.string().catch(""),
    due_date: z.string().catch(""),
    estimate_min: z.number().int().catch(0),
    body: z.string().catch(""),
  })).optional(),
  /** Indexes of actions the user already applied. */
  applied: z.array(z.number().int()).optional(),
  /** What the short labels in actions (T1, D2...) stand for. Kept with the message, never sent to the model. */
  refs: z.record(z.string(), z.object({ id: z.string(), label: z.string() })).optional(),
});
export type CoachOutput = z.infer<typeof CoachPlanSchema>;
export type CoachAction = NonNullable<CoachOutput["actions"]>[number];

const coachSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "plan_title", "tasks", "actions"],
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
          steps: {
            type: "array", description: "2-5 concrete steps, each finishable in one sitting, in order.",
            items: {
              type: "object", additionalProperties: false, required: ["title", "minutes"],
              properties: {
                title: { type: "string", description: "The step, without the time in it." },
                minutes: { type: "integer", description: "Minutes this step really takes for this user, 5 to 120. Size it to the work: different steps take different times." },
              },
            },
          },
          estimate_min: { type: "integer", description: "Total minutes: the sum of the steps' minutes (or your estimate when there are no steps)." },
          priority: { type: "string", enum: ["high", "medium", "low"] },
          difficulty: { type: "string", enum: ["easy", "medium", "difficult"] },
          when: { type: "string", enum: ["today", "tomorrow", "this_week", "later"] },
          depends_on: { type: "array", items: { type: "integer" }, description: "0-based indexes of tasks in this list that must be finished first. Empty if none." },
        },
      },
    },
    actions: {
      type: "array",
      description: "Changes to make in the app (up to 5), only when the user asked for them in this message. The user confirms each one with a button. Empty otherwise. Fill unused fields with \"\" or 0.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "ref", "params", "theme", "topic", "count", "difficulty", "class_id", "kind", "title", "instructions", "due_date", "estimate_min", "body"],
        properties: {
          type: { type: "string", enum: ACTION_TYPES, description: "Which action. See the list of actions in the instructions." },
          ref: { type: "string", description: "Label of the task, project, deck, challenge or template it is about (T1, P2, D1, CH1, TPL1), from \"Things you can point at\". Empty if none." },
          params: { type: "string", description: "The action's values as JSON text, e.g. {\"date\":\"2030-01-15\"}. \"{}\" if it needs none." },
          theme: { type: "string", enum: ["dark", "light", "system", ""], description: "For set_theme." },
          topic: { type: "string", description: "For create_test: the topic, specific enough to write questions (e.g. \"Photosynthesis, grade 8 biology\")." },
          count: { type: "integer", description: "For create_test: number of questions, 3 to 20. Default 10." },
          difficulty: { type: "string", enum: ["easy", "medium", "hard", ""], description: "For create_test." },
          class_id: { type: "string", description: "Id of one of the teacher's classes listed in the context. Empty for personal actions. Never invent an id." },
          kind: { type: "string", enum: ["task", "homework", ""], description: "For class_assignment: task (students tick it off) or homework (students hand in a written answer)." },
          title: { type: "string", description: "For class_assignment, or a short title for create_test." },
          instructions: { type: "string", description: "For class_assignment: what students should do." },
          due_date: { type: "string", description: "YYYY-MM-DD, or empty for no due date. Use the dates in the context." },
          estimate_min: { type: "integer", description: "For class_assignment: minutes it should take, 5 to 480, or 0." },
          body: { type: "string", description: "For class_announcement: the announcement text." },
        },
      },
    },
  },
} as const;

/* ------------------------------------------------------------------ context */
type CtxUser = { id: string; display_name: string; timezone: string; daily_goal: number; weekly_goal: number; current_streak: number; onboarding?: Onboarding };

/** Minutes of working time left today: from now (or the start of the working day, if that's later) to its end. */
function minutesLeftToday(tz: string, dayStart?: string, dayEnd?: string) {
  const now = new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  const [h, m] = now.split(":").map(Number);
  const [sh, sm] = (dayStart ?? "08:00").split(":").map(Number);
  const [eh, em] = (dayEnd ?? "22:00").split(":").map(Number);
  return Math.max(0, eh * 60 + em - Math.max(h * 60 + m, sh * 60 + sm));
}

export type OpenTask = { id: string; title: string; priority: "high" | "medium" | "low"; difficulty: string; due: string | null; est: number | null; spent: number; project: string | null; ageDays: number; steps: { title: string; done: boolean }[] };
export type Insights = { bestHours: number[]; avgSessionMin: number; focus7: number; sessions7: number; activeDays7: number; stuck: string[]; xpBalance: number; freezes: number; bet: { target: number; done: number; stake: number; status: string } | null; weekRank: { rank: number; total: number } | null };

export async function buildContext(user: CtxUser, opts: { weekly?: boolean } = {}) {
  const today = localDay(user.timezone);
  const ws = weekStart(today);
  const [tasks, [focus], [week], lastWeek, steps, hours, [f7], [me], bet, starts] = await Promise.all([
    sql<{ id: string; title: string; status: string; due_date: string | null; priority: "high" | "medium" | "low"; difficulty: string; estimate_min: number | null; completed_day: string | null; project: string | null; spent: number; age: number; postponed: number }[]>`
      select t.id, t.title, t.status, t.postponed_count as postponed, t.due_date::text as due_date, t.priority, t.difficulty, t.estimate_min, t.completed_day::text as completed_day, p.name as project, t.time_spent_sec / 60 as spent,
        (${today}::date - (t.created_at at time zone ${user.timezone})::date)::int as age
      from tasks t left join projects p on p.id = t.project_id
      where t.user_id = ${user.id} and t.parent_id is null and (t.status = 'pending' or t.completed_day = ${today})
      order by t.status, t.due_date asc nulls last limit 60`,
    sql<{ min: number }[]>`select coalesce(sum(actual_sec),0)::int / 60 as min from focus_sessions where user_id = ${user.id} and status = 'completed' and kind = 'focus' and local_day = ${today}`,
    sql<{ done: number }[]>`select count(*)::int as done from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day >= ${ws}`,
    sql<{ day: string; done: number; focus_min: number; xp: number }[]>`
      select d::date::text as day,
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day = d::date) as done,
        (select coalesce(sum(actual_sec),0)::int / 60 from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day = d::date) as focus_min,
        (select coalesce(xp_earned,0) from activity_days where user_id = ${user.id} and day = d::date) as xp
      from generate_series(${addDays(today, -6)}::date, ${today}::date, interval '1 day') d`,
    sql<{ parent_id: string; title: string; status: string }[]>`
      select s.parent_id, s.title, s.status from tasks s join tasks t on t.id = s.parent_id
      where s.user_id = ${user.id} and t.status = 'pending' order by s.created_at`,
    // When this user actually focuses: minutes of finished focus per local hour, last 30 days.
    sql<{ h: number; min: number }[]>`
      select extract(hour from started_at at time zone ${user.timezone})::int as h, sum(actual_sec)::int / 60 as min
      from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed' and started_at > now() - interval '30 days'
      group by 1 order by 2 desc limit 3`,
    sql<{ min: number; n: number; avg: number }[]>`
      select coalesce(sum(actual_sec),0)::int / 60 as min, count(*)::int as n, coalesce(avg(actual_sec),0)::int / 60 as avg
      from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day >= ${addDays(today, -6)}`,
    sql<{ xp_balance: number; streak_freezes: number }[]>`select xp_balance, streak_freezes from users where id = ${user.id}`,
    currentBet(user.id, user.timezone),
    // Minute of the day of the first finished focus session, per active day in the last 14 days.
    sql<{ m: number }[]>`
      select min(extract(hour from started_at at time zone ${user.timezone}) * 60 + extract(minute from started_at at time zone ${user.timezone}))::int as m
      from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day >= ${addDays(today, -13)} group by local_day`,
  ]);
  const stepMap = new Map<string, { title: string; done: boolean }[]>();
  for (const s of steps) { const l = stepMap.get(s.parent_id) ?? []; l.push({ title: s.title, done: s.status === "completed" }); stepMap.set(s.parent_id, l); }
  const stepText = (id: string) => { const l = stepMap.get(id); if (!l?.length) return ""; const next = l.find((x) => !x.done); return `, steps ${l.filter((x) => x.done).length}/${l.length} done${next ? `, next step: "${next.title}"` : ""}`; };
  const line = (t: (typeof tasks)[number]) =>
    `- ${t.title} [${t.priority} priority, ${t.difficulty}${t.estimate_min ? `, ~${t.estimate_min} min` : ""}${t.spent ? `, ${t.spent} min already spent` : ""}${t.due_date ? `, due ${t.due_date}` : ""}${t.project ? `, project: ${t.project}` : ""}${t.status === "pending" && t.age >= 7 ? `, open for ${t.age} days` : ""}${t.status === "pending" ? stepText(t.id) : ""}]`;
  const pending = tasks.filter((t) => t.status === "pending");
  const overdue = pending.filter((t) => t.due_date && t.due_date < today);
  const dueToday = pending.filter((t) => t.due_date === today);
  const upcoming = pending.filter((t) => t.due_date && t.due_date > today && t.due_date <= addDays(today, 7));
  const noDate = pending.filter((t) => !t.due_date);
  const done = tasks.filter((t) => t.status === "completed");
  const localTime = new Date().toLocaleTimeString("en-GB", { timeZone: user.timezone, hour: "2-digit", minute: "2-digit" });
  const minsLeft = minutesLeftToday(user.timezone, user.onboarding?.dayStart, user.onboarding?.dayEnd);
  const plannedMin = [...overdue, ...dueToday].reduce((a, t) => a + Math.max(0, (t.estimate_min ?? 30) - t.spent), 0);

  // Signals a good coach would notice: tasks that keep sitting there, or that already took longer than planned.
  const stuck = pending.filter((t) => t.age >= 7 || (t.estimate_min && t.spent > t.estimate_min * 1.3)).slice(0, 5).map((t) => t.title);
  const insights: Insights = {
    bestHours: hours.filter((h) => h.min >= 20).map((h) => h.h),
    avgSessionMin: f7.avg, focus7: f7.min, sessions7: f7.n,
    activeDays7: lastWeek.filter((d) => d.done || d.focus_min).length,
    stuck, xpBalance: me?.xp_balance ?? 0, freezes: me?.streak_freezes ?? 0,
    bet: bet ? { target: bet.target, done: bet.done, stake: bet.stake, status: bet.status } : null,
    weekRank: null,
  };
  const open: OpenTask[] = pending.map((t) => ({ id: t.id, title: t.title, priority: t.priority, difficulty: t.difficulty, due: t.due_date, est: t.estimate_min, spent: t.spent, project: t.project, ageDays: t.age, steps: stepMap.get(t.id) ?? [] }));
  const hourName = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const [dh, dm] = (user.onboarding?.dayStart ?? "08:00").split(":").map(Number);
  const patterns = detectPatterns({
    today, firstStarts: starts.map((s) => s.m), dayStart: (dh || 0) * 60 + (dm || 0),
    tasks: pending.map((t) => ({ title: t.title, due: t.due_date, est: t.estimate_min, spent: t.spent, postponed: t.postponed, steps: stepMap.get(t.id)?.length ?? 0 })),
  });

  let weeklyText = "";
  if (opts.weekly) {
    const [{ completed_week, open_overdue, created_week }] = await sql<{ completed_week: number; open_overdue: number; created_week: number }[]>`
      select
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day >= ${addDays(today, -6)}) as completed_week,
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' and due_date < ${today}) as open_overdue,
        (select count(*)::int from tasks where user_id = ${user.id} and parent_id is null and created_at >= now() - interval '7 days') as created_week`;
    weeklyText = `\n\nCompleted in 7 days: ${completed_week}. Created in 7 days: ${created_week}. Still overdue: ${open_overdue}.`;
  }

  return {
    today, localTime, open, insights, patterns,
    prefs: { dayStart: user.onboarding?.dayStart ?? "08:00", dayEnd: user.onboarding?.dayEnd ?? "22:00", light: user.onboarding?.planStyle === "light" },
    done: done.map((t) => t.title),
    stats: { doneToday: done.length, pending: pending.length, overdue: overdue.length, focusMin: focus.min, weekDone: week.done, minsLeft, plannedMin },
    weekly: lastWeek,
    text: [
      `User: ${user.display_name}. Today is ${today} (${new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}), local time ${localTime} (${user.timezone}).`,
      `About the user: ${describeOnboarding(user.onboarding)}`,
      `Daily goal: ${user.daily_goal} tasks. Weekly goal: ${user.weekly_goal} tasks (${week.done} done this week). Current streak: ${user.current_streak} days${insights.freezes ? ` (${insights.freezes} Streak Freeze${insights.freezes === 1 ? "" : "s"} held)` : ""}. Focus today: ${focus.min} min.`,
      `Time check: about ${minsLeft} minutes left in today's working hours; overdue + due-today tasks need about ${plannedMin} minutes${plannedMin > minsLeft ? " (MORE than the time available: the plan is unrealistic unless something moves)" : ""}.`,
      `Focus pattern: ${f7.n} finished focus sessions in the last 7 days (${f7.min} min, average ${f7.avg} min each), active on ${insights.activeDays7} of 7 days.${insights.bestHours.length ? ` Most focused hours (last 30 days): ${insights.bestHours.map(hourName).join(", ")}. Put the hardest work there when possible.` : " Not enough sessions yet to know their best hours."}`,
      insights.bet ? `Focus Bet this week: ${insights.bet.done} of ${insights.bet.target} sessions (${insights.bet.stake} XP staked, ${insights.bet.status}).${insights.bet.status === "active" ? " Each finished 10+ minute session counts toward it." : ""}` : "",
      stuck.length ? `Possibly stuck (open 7+ days or over estimate): ${stuck.join("; ")}. Suggest shrinking, splitting or dropping these.` : "",
      patterns.length ? `Patterns noticed in their data (mention the relevant one kindly, never shame):\n${patternText(patterns)}` : "",
      `XP comes only from finished focus sessions (10+ minutes); ticking tasks off pays no XP. XP balance: ${insights.xpBalance}.`,
      `Last 7 days (day: tasks done, focus minutes, XP):\n${lastWeek.map((d) => `- ${d.day}: ${d.done} tasks, ${d.focus_min} min focus, ${d.xp} XP`).join("\n")}`,
      `Completed today (${done.length}):\n${done.map(line).join("\n") || "- none"}`,
      `Overdue (${overdue.length}):\n${overdue.map(line).join("\n") || "- none"}`,
      `Due today (${dueToday.length}):\n${dueToday.map(line).join("\n") || "- none"}`,
      `Due in the next 7 days (${upcoming.length}):\n${upcoming.map(line).join("\n") || "- none"}`,
      `No due date (${noDate.length}):\n${noDate.slice(0, 15).map(line).join("\n") || "- none"}`,
    ].filter(Boolean).join("\n\n") + weeklyText,
  };
}

export type CoachContext = Awaited<ReturnType<typeof buildContext>>;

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

const SYSTEM = `You are the ZERLAY Accountability Coach inside the ZERLAY productivity app. ZERLAY means "Zero Delay": you help people stop procrastinating and execute. In the app you appear as Later, a fluffy orange character: if the user calls you Later, answer as Later. You are the reformed version of "later": you know every excuse, and you turn big tasks into small first steps. Keep the character light; the plan always comes first.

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
- Read the patterns in the data before answering: put demanding work in the user's most focused hours, name tasks that look stuck and offer to shrink, split or drop them, and use the last 7 days to set a realistic load (don't plan 5 hours of focus for someone averaging 40 minutes a day).
- When you give an order or schedule, name the actual tasks and their next step from the data, with clock times when it helps (e.g. "16:00–16:40 Essay: outline 2 body paragraphs").
- Choose the time of every step yourself from the size of the work and this user's data (their average focus session, what they did in the last 7 days, how long similar tasks took). Never default to 25 minutes: a quick step can be 10 minutes, deep work 45-90. Put each step's minutes in its "minutes" field, not in its title.
- If the user has an active Focus Bet, mention how many sessions are left when it is relevant. XP comes only from finished focus sessions of 10+ minutes; never promise XP for ticking tasks.
- Remember the earlier messages in this conversation: follow up on what you suggested last time instead of repeating it.
- Only put items in "tasks" when the user asked for a plan, a breakdown, or new work to add. The user reviews and accepts them; they are not added automatically. Leave "tasks" empty for check-ins, questions, reviews and reports.
- You can change almost anything in the app with "actions": tasks, projects, settings, the focus timer, Focus Shield, study material, XP spending and (for teachers) classes. Only propose actions the user asked for in this message. Point at existing things only with the labels under "Things you can point at"; if it isn't clear which one the user means, ask instead of guessing. Use only class ids listed under "Teacher's classes". Each action shows as a card the user confirms, so say "I've prepared it, press Apply" rather than claiming it is done. Teacher work for a class goes in "actions", not in "tasks". A new single task the user asks for is a create_task action; a plan of several tasks with steps goes in "tasks".

${ACTION_GUIDE}`;

export type CoachTurn = { role: "user" | "assistant"; content: string };

/** Cheaper model for short, well-defined jobs (grading answers). Defaults to the main model. */
export const AI_MODEL_FAST = process.env.AI_MODEL_FAST || AI_MODEL;

const LANGUAGE: Record<string, string> = { ru: "Russian", az: "Azerbaijani" };
/** Instruction that makes the model answer in the user's interface language (English needs none). */
export function languageNote(locale?: string): string {
  const name = locale ? LANGUAGE[locale] : undefined;
  return name ? `\n\nLanguage: write every text the user sees (reply, plan title, task titles, steps, explanations) in ${name}, whatever language the data is in. Keep task names the user wrote as they are.` : "";
}
const FIXED: Record<string, { refused: string; failed: string }> = {
  en: { refused: "I can’t help with that one. Let’s get back to what you want to get done today.", failed: "Sorry, I couldn’t put that together. Could you rephrase?" },
  ru: { refused: "С этим я помочь не могу. Давайте вернёмся к тому, что вы хотите сделать сегодня.", failed: "Не получилось собрать ответ. Попробуйте сформулировать иначе." },
  az: { refused: "Bununla kömək edə bilmərəm. Gəl bu gün etmək istədiyin işə qayıdaq.", failed: "Cavabı hazırlaya bilmədim. Başqa cür yazmağa çalış." },
};

export async function runCoach(opts: { userId: string; kind: string; plan: Plan; context: string; history: CoachTurn[]; message: string; locale?: string; classIds?: string[]; refs?: Refs; teacher?: boolean }): Promise<{ output: CoachOutput; refused: boolean }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.map((h) => ({ role: h.role, content: h.content }) as Anthropic.Beta.BetaMessageParam),
    { role: "user", content: opts.message },
  ];
  while (messages.length && messages[0].role !== "user") messages.shift();
  const r = await callStructured<CoachOutput>({
    userId: opts.userId, kind: opts.kind, messages, schema: coachSchema as unknown as Record<string, unknown>,
    system: [
      { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
      { type: "text", text: `${capabilities(opts.plan)}\n\nCurrent data:\n${opts.context}${languageNote(opts.locale)}` },
    ],
    parse: (v) => CoachPlanSchema.parse(v),
    // Planning and prioritising benefit from more reasoning than a one-line next step.
    effort: "medium",
  });
  const fixed = FIXED[opts.locale ?? "en"] ?? FIXED.en;
  if (r.refused) return { refused: true, output: { reply: fixed.refused, plan_title: "", tasks: [] } };
  const parsed: CoachOutput = r.data ?? { reply: fixed.failed, plan_title: "", tasks: [] };
  parsed.actions = cleanActions(parsed.actions ?? [], opts.classIds ?? [], opts.refs ?? {}, { teacher: opts.teacher });
  delete parsed.applied;
  if (parsed.actions.length && opts.refs) parsed.refs = opts.refs; else delete parsed.refs;
  parsed.tasks = parsed.tasks.slice(0, 8).map((t, i, all) => ({
    ...t,
    title: t.title.slice(0, 160),
    ...sizedSteps(t.steps, t.estimate_min),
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

export async function runNextStep(userId: string, task: { title: string; description: string; steps: { title: string; done: boolean }[]; spentMin: number; estimateMin: number | null }, locale?: string): Promise<NextStep | null> {
  const r = await callStructured<NextStep>({
    userId, kind: "next_step", schema: nextStepSchema as unknown as Record<string, unknown>, maxTokens: 1500,
    system: [{ type: "text", text: "You help people beat procrastination by naming the single next small action for a task. Be concrete and physical (open, write, list, draft, read). Never give a list. Never moralize." + languageNote(locale) }],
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

export { offlinePlan } from "./coach-offline";

export type { Tier };
