import { z } from "zod";
import type { CoachAction } from "@/lib/server/ai";

/** A plan step: { title, minutes } from the coach. Plans saved earlier hold plain text, sometimes "Outline (10 min)". */
export type PlanStep = string | { title: string; minutes: number };
export function stepParts(s: PlanStep): { title: string; minutes: number } {
  if (typeof s !== "string") return { title: s.title, minutes: s.minutes > 0 ? s.minutes : 0 };
  const m = s.match(/^(.*?)\s*\((\d{1,3})\s*min\)\s*$/);
  return m ? { title: m[1], minutes: Number(m[2]) } : { title: s, minutes: 0 };
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/**
 * Cleans the steps of one planned task and sets its total. Each step keeps the minutes the coach chose (5 to 120);
 * the task's estimate is their sum, so the task, its steps and its timer agree.
 */
export function sizedSteps(steps: PlanStep[], estimate: number): { steps: { title: string; minutes: number }[]; estimate_min: number } {
  const list = steps.slice(0, 8).map(stepParts)
    .map((x) => ({ title: x.title.trim().slice(0, 160), minutes: x.minutes ? clamp(x.minutes, 5, 120) : 0 }))
    .filter((x) => x.title);
  const sum = list.reduce((a, x) => a + x.minutes, 0);
  return { steps: list, estimate_min: clamp(sum || estimate || 15, 5, 480) };
}

/* ------------------------------------------------------------------ actions the coach can propose */

/**
 * Things in the user's data the coach may point at. The model only ever sees short labels (T1, P2, D1...), never ids;
 * the server keeps the label -> id map with the message, so a made-up label simply doesn't match anything.
 */
export type Ref = { id: string; label: string };
export type Refs = Record<string, Ref>;
export const REF_KINDS = { task: "T", project: "P", deck: "D", challenge: "CH", template: "TPL" } as const;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optDate = z.union([date, z.literal("")]).optional().catch(undefined);
const prio = z.enum(["high", "medium", "low"]).optional().catch(undefined);
const diff = z.enum(["easy", "medium", "difficult"]).optional().catch(undefined);
const mins = (lo: number, hi: number) => z.coerce.number().int().min(lo).max(hi);
const text = (max: number) => z.string().trim().min(1).max(max);
const none = z.object({}).passthrough().transform(() => ({}));
const domain = z.string().trim().toLowerCase().min(3).max(100);
const optional = <T extends z.ZodTypeAny>(t: T) => t.optional().catch(undefined);

/** Every action, what it needs, and which label (if any) it points at. Nothing here runs anything. */
export const ACTIONS = {
  // Tasks
  create_task: { ref: null, params: z.object({ title: text(160), due: optDate, minutes: optional(mins(5, 480)), priority: prio, difficulty: diff, project: optional(z.string()) }) },
  update_task: { ref: "task", params: z.object({ title: optional(text(160)), due: optDate, minutes: optional(mins(5, 480)), priority: prio, difficulty: diff }).refine((p) => Object.values(p).some((v) => v !== undefined)) },
  move_task: { ref: "task", params: z.object({ date }) },
  complete_task: { ref: "task", params: none },
  delete_task: { ref: "task", params: none },
  add_step: { ref: "task", params: z.object({ title: text(160), minutes: optional(mins(5, 120)) }) },
  create_project: { ref: null, params: z.object({ name: text(60) }) },
  complete_project: { ref: "project", params: none },
  // Settings
  set_theme: { ref: null, params: z.object({ theme: z.enum(["dark", "light", "system"]) }) },
  set_language: { ref: null, params: z.object({ locale: z.enum(["en", "ru", "az"]) }) },
  set_goals: { ref: null, params: z.object({ daily: optional(mins(1, 20)), weekly: optional(mins(1, 100)) }).refine((p) => !!(p.daily || p.weekly)) },
  set_focus_timer: { ref: null, params: z.object({ focus: mins(5, 240), short: optional(mins(1, 60)), long: optional(mins(1, 120)) }) },
  set_notifications: { ref: null, params: z.object({ on: z.boolean() }) },
  set_privacy: { ref: null, params: z.object({ public: optional(z.boolean()), activity: optional(z.boolean()) }).refine((p) => p.public !== undefined || p.activity !== undefined) },
  // Focus
  start_focus: { ref: "task?", params: z.object({ minutes: mins(5, 240) }) },
  shield_sites: { ref: null, params: z.object({ add: optional(z.array(domain).max(20)), remove: optional(z.array(domain).max(20)), enabled: optional(z.boolean()) }).refine((p) => !!(p.add?.length || p.remove?.length || p.enabled !== undefined)) },
  // Study
  create_test: { ref: null, params: none },
  create_deck: { ref: null, params: z.object({ title: text(80), subject: optional(z.string().trim().max(60)), cards: z.array(z.object({ front: text(500), back: text(1000) })).min(1).max(30) }) },
  delete_deck: { ref: "deck", params: none },
  create_exam: { ref: null, params: z.object({ title: text(80), subject: optional(z.string().trim().max(60)), date, topics: optional(z.array(text(60)).max(30)), minutes_per_day: optional(mins(10, 300)) }) },
  create_notes: { ref: null, params: z.object({ title: optional(z.string().trim().max(120)), text: z.string().trim().min(40).max(20000) }) },
  // XP
  buy_streak_freeze: { ref: null, params: none },
  place_focus_bet: { ref: null, params: z.object({ stake: mins(1, 100000), target: mins(1, 50) }) },
  join_challenge: { ref: "challenge", params: none },
  // Teachers
  class_assignment: { ref: null, params: none },
  class_announcement: { ref: null, params: none },
  create_class: { ref: null, params: z.object({ name: text(80), subject: optional(z.string().trim().max(60)) }) },
  apply_class_template: { ref: "template", params: none },
} as const;
export type ActionType = keyof typeof ACTIONS;
export const ACTION_TYPES = Object.keys(ACTIONS) as [ActionType, ...ActionType[]];
/** Actions that remove something: the card asks once more before it runs. */
export const DESTRUCTIVE: ReadonlySet<string> = new Set(["delete_task", "delete_deck"]);
const TEACHER_ONLY: ReadonlySet<string> = new Set(["class_assignment", "class_announcement", "create_class", "apply_class_template"]);
export const MAX_ACTIONS = 5;

/** Reads the coach's "params" text as JSON (an empty or broken text is {}). */
function readParams(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) };
  if (typeof raw !== "string" || !raw.trim()) return {};
  try { const v = JSON.parse(raw); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

/**
 * Keeps only actions the app can carry out: known types, the fields each one needs, labels that point at the user's
 * own things, and class ids that belong to this teacher. Anything else is dropped rather than shown as a button that
 * would fail. Each kept action gets its checked values in "args".
 */
export function cleanActions(actions: CoachAction[], classIds: string[], refs: Refs = {}, opts: { teacher?: boolean } = {}): CoachAction[] {
  const own = new Set(classIds);
  const day = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "");
  const teacher = opts.teacher ?? classIds.length > 0;
  return actions.flatMap((a): CoachAction[] => {
    const spec = ACTIONS[a.type as ActionType];
    if (!spec) return [];
    if (TEACHER_ONLY.has(a.type) && !teacher) return [];
    const base: CoachAction = { ...a, topic: (a.topic ?? "").trim().slice(0, 200), title: (a.title ?? "").trim().slice(0, 120), instructions: (a.instructions ?? "").trim().slice(0, 1000), body: (a.body ?? "").trim().slice(0, 2000), due_date: day(a.due_date ?? ""), ref: (a.ref ?? "").trim().toUpperCase(), params: "" };
    if (a.class_id && !own.has(a.class_id)) return [];
    // The label must exist and be the right kind (T for tasks, D for decks...). "task?" means a task is optional.
    if (spec.ref) {
      const prefix = REF_KINDS[spec.ref.replace("?", "") as keyof typeof REF_KINDS];
      const fits = !!refs[base.ref] && new RegExp(`^${prefix}\\d+$`).test(base.ref);
      if (spec.ref.endsWith("?")) { if (base.ref && !fits) return []; }
      else if (!fits) return [];
    } else base.ref = "";
    const raw = readParams(a.params);
    // The four original actions keep their own fields; set_theme may come either way.
    if (a.type === "set_theme" && !raw.theme && a.theme) raw.theme = a.theme;
    const parsed = spec.params.safeParse(raw);
    if (!parsed.success) return [];
    const args = parsed.data as Record<string, unknown>;
    switch (a.type) {
      case "set_theme": return [{ ...base, theme: args.theme as CoachAction["theme"], class_id: "", args }];
      case "create_test": return base.topic.length >= 2 ? [{ ...base, count: Math.min(20, Math.max(3, a.count || 10)), difficulty: a.difficulty || "medium", args: {} }] : [];
      case "class_assignment": return a.class_id && base.title && a.kind ? [{ ...base, estimate_min: a.estimate_min >= 5 ? Math.min(480, a.estimate_min) : 0, args: {} }] : [];
      case "class_announcement": return a.class_id && base.body ? [{ ...base, args: {} }] : [];
      case "apply_class_template": return a.class_id ? [{ ...base, args: {} }] : [];
      case "create_task": {
        // A project label that doesn't exist is dropped, not fatal: the task is still useful without it.
        const p = typeof args.project === "string" ? args.project.trim().toUpperCase() : "";
        if (p && /^P\d+$/.test(p) && refs[p]) args.project = p; else delete args.project;
        return [{ ...base, class_id: "", args }];
      }
      default: return [{ ...base, class_id: "", args }];
    }
  }).slice(0, MAX_ACTIONS);
}

/** Short guide for the model: each action and the JSON it puts in "params". */
export const ACTION_GUIDE = `Actions you can propose (type: what it does; "ref" = a label from "Things you can point at"; "params" = JSON text):
- create_task: add a task. params {"title":"...","due":"YYYY-MM-DD","minutes":40,"priority":"high|medium|low","difficulty":"easy|medium|difficult","project":"P1"} (only title is required)
- update_task (ref T#): change a task. params with only what changes: {"title","due","minutes","priority","difficulty"}
- move_task (ref T#): move it to a day. params {"date":"YYYY-MM-DD"}
- complete_task (ref T#): tick it off. params {}
- delete_task (ref T#): delete it. params {}
- add_step (ref T#): add a step to it. params {"title":"...","minutes":15}
- create_project: params {"name":"..."}
- complete_project (ref P#): params {}
- set_theme: params {"theme":"dark|light|system"}
- set_language: the app's language. params {"locale":"en|ru|az"}
- set_goals: daily and weekly task goals. params {"daily":5,"weekly":20}
- set_focus_timer: default timer lengths in minutes. params {"focus":40,"short":5,"long":15}
- set_notifications: all in-app notifications on or off. params {"on":true}
- set_privacy: public profile and showing activity to friends. params {"public":false,"activity":true}
- start_focus (ref T# optional): start a focus session now. params {"minutes":40}
- shield_sites: Focus Shield's blocked sites. params {"add":["youtube.com"],"remove":["x.com"],"enabled":true}
- create_test: a practice test (fill the topic, count and difficulty fields; with class_id it is also assigned to that class). params {}
- create_deck: flashcards. params {"title":"...","subject":"...","cards":[{"front":"...","back":"..."}]} (up to 30 cards)
- delete_deck (ref D#): params {}
- create_exam: an exam prep plan. params {"title":"...","subject":"...","date":"YYYY-MM-DD","topics":["..."],"minutes_per_day":45}
- create_notes: revision notes from text the user gave you. params {"title":"...","text":"the user's text"}
- buy_streak_freeze: spends XP. params {}
- place_focus_bet: this week's Focus Bet. params {"stake":50,"target":5}
- join_challenge (ref CH#): params {}
- class_assignment, class_announcement: teachers only (fill class_id, kind, title, instructions, due_date, estimate_min, body). params {}
- create_class: teachers only. params {"name":"...","subject":"..."}
- apply_class_template (ref TPL#, with class_id): teachers only. params {}
You cannot change payments or subscriptions, the password, the email, the account itself (deleting it) or admin settings: if asked, say where in Settings the user can do it.`;
