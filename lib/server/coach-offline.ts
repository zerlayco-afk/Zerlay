import { planFor } from "@/lib/planner";
import { addDays } from "./time";
import type { CoachOutput, CoachContext, OpenTask } from "./ai";
import { words, type Lang, type Words } from "./coach-offline-text";

/**
 * The coach without an AI key: deterministic rules over the user's real tasks, deadlines, steps and focus history.
 * It never invents data. Every task, time and number in a reply comes from the context.
 */

type Ctx = Pick<CoachContext, "today" | "localTime" | "open" | "insights" | "done" | "stats" | "weekly" | "prefs">;

const remaining = (t: OpenTask) => Math.max(10, (t.est ?? 30) - t.spent);
const nextStep = (t: OpenTask) => t.steps.find((s) => !s.done)?.title ?? null;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const hh = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
// The reply language. offlinePlan() sets it before doing anything else, and everything below is
// synchronous, so one request's language can't leak into another's.
let W: Words = words("en");
const list = (xs: string[]) => W.list(xs);
const q = (s: string) => W.q(s);

/** Urgency score with a human reason, used for every ordering below. */
export function rank(t: OpenTask, today: string): { score: number; why: string } {
  const prio = t.priority === "high" ? 30 : t.priority === "medium" ? 15 : 0;
  if (t.due && t.due < today) { const d = daysBetween(t.due, today); return { score: 100 + d * 5 + prio, why: W.why.overdue(d) }; }
  if (t.due === today) return { score: 80 + prio, why: t.priority === "high" ? W.why.dueTodayHigh : W.why.dueToday };
  if (t.due) {
    const d = daysBetween(today, t.due);
    if (d <= 7) return { score: 60 - d * 5 + prio, why: d === 1 ? W.why.dueTomorrow : W.why.dueIn(d, t.est && t.est >= 45 ? t.est : null) };
  }
  if (t.priority === "high") return { score: 35, why: W.why.high };
  if (remaining(t) <= 15) return { score: 20, why: W.why.quick(remaining(t)) };
  return { score: 10 + prio - Math.min(10, t.ageDays), why: t.ageDays >= 7 ? W.why.openFor(t.ageDays) : W.why.none };
}

const ordered = (ctx: Ctx) => [...ctx.open].map((t) => ({ t, ...rank(t, ctx.today) })).sort((a, b) => b.score - a.score);

function startLine(t: OpenTask) {
  const s = nextStep(t);
  return s ? W.startStep(t.title, s) : W.startSession(t.title);
}

function bestHourNote(ctx: Ctx, nowMin: number) {
  const later = ctx.insights.bestHours.find((h) => h * 60 > nowMin);
  return later !== undefined ? W.bestHour(hh(later * 60)) : "";
}

/** A timed plan for the rest of today, built only from real open tasks. */
function planDay(ctx: Ctx, light = false): string {
  const s = ctx.stats;
  if (!ctx.open.length) return W.day.noOpen;
  const [h, m] = ctx.localTime.split(":").map(Number);
  const [sh, sm] = ctx.prefs.dayStart.split(":").map(Number);
  const early = h * 60 + m < sh * 60 + sm;
  let clock = early ? sh * 60 + sm : Math.ceil((h * 60 + m + 5) / 5) * 5;
  if (s.minsLeft < 15) {
    const top = ordered(ctx)[0];
    return `${W.day.over(ctx.prefs.dayEnd, top.t.title, top.why)}${nextStep(top.t) ? W.firstStep(nextStep(top.t)!) : ""}`;
  }
  // A light plan keeps to about three blocks; a detailed one fills the time left.
  const budget = light ? Math.min(s.minsLeft, 150) : s.minsLeft;
  const rows: string[] = [];
  const later: string[] = [];
  let used = 0, sinceBreak = 0;
  const queue = ordered(ctx);
  for (const { t, why } of queue) {
    const need = Math.min(remaining(t), 90);
    if (used + need > budget || (light && rows.filter((r) => !r.endsWith(W.day.brk)).length >= 3)) { later.push(t.title); continue; }
    if (sinceBreak >= 50) { rows.push(`${hh(clock)}–${hh(clock + 10)} ${W.day.brk}`); clock += 10; used += 10; sinceBreak = 0; }
    const step = nextStep(t);
    rows.push(`${hh(clock)}–${hh(clock + need)} ${t.title}${step ? `: ${step}` : ""} (${why})`);
    clock += need; used += need; sinceBreak += need;
  }
  if (!rows.length) {
    const top = queue[0];
    return `${W.day.tooLittle(s.minsLeft, top.t.title, top.why)}\n\n${W.nextAction(startLine(top.t))}`;
  }
  const avg = ctx.insights.focus7 / 7;
  const heavy = avg >= 5 && used > avg * 3 && used > 120;
  return [
    s.plannedMin > s.minsLeft
      ? W.day.overBudget(s.plannedMin, s.minsLeft)
      : early ? W.day.early(ctx.prefs.dayStart) : W.day.rest(ctx.prefs.dayEnd),
    rows.map((r, i) => `${i + 1}. ${r}`).join("\n"),
    later.length ? W.day.later(light, list(later.slice(0, 4)), later.length - 4) : "",
    heavy ? W.day.heavy(Math.round(avg)) : "",
    bestHourNote(ctx, h * 60 + m).trim(),
    W.nextAction(startLine(queue[0].t)),
  ].filter(Boolean).join("\n\n");
}

function prioritize(ctx: Ctx): string {
  const top = ordered(ctx).slice(0, 3);
  if (!top.length) return W.prio.none;
  const ord = W.prio.ord;
  const rest = ctx.open.length - top.length;
  return [
    top.map((x, i) => `${W.prio.line(i + 1, ord[i], x.t.title, x.why)}${nextStep(x.t) ? W.nextStepInline(nextStep(x.t)!) : ""}`).join("\n"),
    rest > 0 ? W.prio.rest(rest) : "",
    ctx.insights.stuck.length ? W.prio.stuck(ctx.insights.stuck[0]) : "",
    W.nextAction(startLine(top[0].t)),
  ].filter(Boolean).join("\n\n");
}

function behind(ctx: Ctx): string {
  const o = ordered(ctx);
  if (!o.length) return W.behind.none;
  const keep = o[0];
  const move = o.slice(1).filter((x) => x.t.due && x.t.due <= ctx.today).map((x) => x.t.title);
  const shrink = remaining(keep.t) > 45;
  return [
    W.behind.keep(keep.t.title, keep.why),
    shrink ? W.behind.shrink(remaining(keep.t)) : W.behind.fits(remaining(keep.t)),
    move.length ? W.behind.move(list(move.slice(0, 4))) : "",
    ctx.insights.freezes ? W.behind.freezes(ctx.insights.freezes) : "",
    W.nextAction(startLine(keep.t)),
  ].filter(Boolean).join("\n\n");
}

function report(ctx: Ctx): string {
  const s = ctx.stats;
  const tomorrow = ordered(ctx)[0];
  return [
    s.doneToday ? W.report.done(s.doneToday, list(ctx.done.slice(0, 5)), ctx.done.length > 5) : W.report.none,
    W.report.stats(s.focusMin, s.pending, s.overdue, s.weekDone),
    ctx.insights.bet?.status === "active" ? W.report.bet(ctx.insights.bet.done, ctx.insights.bet.target) : "",
    tomorrow ? W.report.tomorrow(tomorrow.t.title, tomorrow.why, nextStep(tomorrow.t)) : W.report.tomorrowNone,
  ].filter(Boolean).join("\n\n");
}

function weeklyReview(ctx: Ctx): string {
  const w = ctx.weekly;
  const done = w.reduce((a, d) => a + d.done, 0);
  const focus = w.reduce((a, d) => a + d.focus_min, 0);
  const active = w.filter((d) => d.done || d.focus_min).length;
  const best = [...w].sort((a, b) => b.focus_min + b.done * 25 - (a.focus_min + a.done * 25))[0];
  const zero = w.filter((d) => !d.done && !d.focus_min).map((d) => W.weekday(d.day));
  const dayName = (d: string) => W.weekday(d);
  const tips: string[] = [];
  if (active < 4) tips.push(W.weekly.tipActive);
  if (ctx.stats.overdue) tips.push(W.weekly.tipOverdue(ctx.stats.overdue));
  if (ctx.insights.stuck.length) tips.push(W.weekly.tipStuck(ctx.insights.stuck[0]));
  if (ctx.insights.avgSessionMin && ctx.insights.avgSessionMin < 20) tips.push(W.weekly.tipShort);
  if (ctx.insights.bestHours.length) tips.push(W.weekly.tipBest(hh(ctx.insights.bestHours[0] * 60)));
  if (!tips.length) tips.push(W.weekly.tipKeep);
  return [
    W.weekly.summary(done, focus, ctx.insights.sessions7, active),
    best && (best.done || best.focus_min) ? W.weekly.best(dayName(best.day), best.done, best.focus_min) : "",
    zero.length && zero.length < 7 ? W.weekly.quiet(list(zero)) : "",
    `${W.weekly.next}\n${tips.slice(0, 3).map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
}

function planWeek(ctx: Ctx): string {
  if (!ctx.open.length) return W.week.none;
  const days = Array.from({ length: 7 }, (_, i) => addDays(ctx.today, i));
  const load = new Map(days.map((d) => [d, [] as string[]]));
  const mins = new Map(days.map((d) => [d, 0]));
  const cap = Math.max(60, Math.min(180, Math.round((ctx.insights.focus7 / Math.max(1, ctx.insights.activeDays7)) * 1.2) || 90));
  for (const { t } of ordered(ctx)) {
    const need = Math.min(remaining(t), 120);
    // Due work goes on or before its date; anything else on the lightest day with room.
    const deadline = t.due && t.due <= days[6] ? (t.due < ctx.today ? ctx.today : t.due) : days[6];
    const options = days.filter((d) => d <= deadline);
    const day = options.find((d) => mins.get(d)! + need <= cap) ?? options.sort((a, b) => mins.get(a)! - mins.get(b)!)[0];
    load.get(day)!.push(`${t.title} (${W.week.min(need)})`);
    mins.set(day, mins.get(day)! + need);
  }
  const dayName = (d: string) => d === ctx.today ? W.week.today : W.cap(W.weekday(d));
  return [
    W.week.intro(cap),
    days.filter((d) => load.get(d)!.length).map((d) => `${dayName(d)}: ${load.get(d)!.join("; ")}`).join("\n"),
    W.week.footer,
    W.nextAction(startLine(ordered(ctx)[0].t)),
  ].join("\n\n");
}

/** Finds an open task the user named in their message. */
function mentioned(ctx: Ctx, message: string) {
  const m = message.toLowerCase();
  let best: { t: OpenTask; hits: number } | null = null;
  for (const t of ctx.open) {
    const words = t.title.toLowerCase().split(/[^a-z0-9а-яёəğıöşüç]+/i).filter((w) => w.length > 3);
    const hits = words.filter((w) => m.includes(w)).length;
    if (hits && hits >= Math.min(2, words.length) && (!best || hits > best.hits)) best = { t, hits };
  }
  return best?.t ?? null;
}

function chat(ctx: Ctx, message: string): CoachOutput | null {
  const m = message.toLowerCase();
  const o = ordered(ctx);
  const top = o[0];
  const none = (reply: string): CoachOutput => ({ reply, plan_title: "", tasks: [] });

  if (W.chat.stuckRe.test(m)) {
    if (!top) return none(W.chat.stuckNone);
    const step = nextStep(top.t);
    return none([
      W.chat.stuck1,
      W.chat.stuckTake(top.t.title, top.why, step),
      W.chat.stuck3,
      ctx.insights.stuck.includes(top.t.title) ? W.chat.stuckOld : "",
    ].filter(Boolean).join("\n\n"));
  }
  if (W.chat.tiredRe.test(m)) {
    const easy = o.find((x) => x.t.difficulty === "easy" || remaining(x.t) <= 15) ?? top;
    return none([
      W.chat.tired1,
      easy ? W.chat.tiredPick(easy.t.title, remaining(easy.t)) : W.chat.tiredAny,
      W.chat.tired3,
      ctx.insights.freezes ? W.chat.tiredFreeze(ctx.insights.freezes) : "",
    ].filter(Boolean).join("\n\n"));
  }
  if (W.chat.nextRe.test(m)) {
    if (!top) return none(W.chat.nextNone);
    return none(`${W.chat.nextDo(top.t.title, top.why)}${o[1] ? W.chat.nextAfter(o[1].t.title, o[1].why) : ""}\n\n${W.nextAction(startLine(top.t))}`);
  }
  if (W.chat.dayRe.test(m)) return none(planDay(ctx, ctx.prefs.light));
  if (W.chat.prioRe.test(m)) return none(prioritize(ctx));
  if (W.chat.behindRe.test(m)) return none(behind(ctx));
  if (W.chat.weekRe.test(m) && W.chat.planRe.test(m)) return none(planWeek(ctx));
  if (W.chat.xpRe.test(m)) {
    const b = ctx.insights.bet;
    return none([
      W.chat.xp1(ctx.insights.xpBalance),
      b ? W.chat.xpBet(b.done, b.target, b.status) : W.chat.xpNoBet,
      ctx.insights.freezes ? W.chat.xpFreeze(ctx.insights.freezes) : W.chat.xpNoFreeze,
      top ? W.chat.xpFast(top.t.title) : "",
    ].filter(Boolean).join("\n\n"));
  }

  // The user named one of their own tasks: give its steps and how to start.
  const t = mentioned(ctx, message);
  if (t) {
    const r = rank(t, ctx.today);
    const open = t.steps.filter((s) => !s.done);
    if (open.length) return none(`${W.chat.remaining(t.title, r.why)}\n${open.slice(0, 6).map((s, i) => `${i + 1}. ${s.title}`).join("\n")}\n\n${W.nextAction(startLine(t))}`);
    const p = planFor(t.title);
    if (p.tasks.length && W === EN) {
      const steps = p.tasks[0].steps.filter((x) => !x.later).slice(0, 5);
      return {
        reply: `${q(t.title)} is ${r.why}. Here’s a way to break it down. Add the steps and work through them one session at a time.`,
        plan_title: `Steps for ${t.title}`.slice(0, 80),
        tasks: [{ title: t.title, steps: steps.map((x) => ({ title: x.text, minutes: x.min })), estimate_min: steps.reduce((a, x) => a + x.min, 0) || 20, priority: t.priority, difficulty: "medium", when: r.score >= 80 ? "today" : "this_week", depends_on: [] }],
      };
    }
  }
  return null;
}

const EN = words("en");

export function offlinePlan(message: string, ctx: Ctx, kind?: string, lang: Lang = "en"): CoachOutput {
  W = lang === "en" ? EN : words(lang);
  const none = (reply: string): CoachOutput => ({ reply, plan_title: "", tasks: [] });
  if (kind === "report") return none(report(ctx));
  if (kind === "weekly_review") return none(weeklyReview(ctx));
  if (kind === "plan_day") return none(planDay(ctx, ctx.prefs.light));
  if (kind === "prioritize") return none(prioritize(ctx));
  if (kind === "behind") return none(behind(ctx));
  if (kind === "plan_week") return none(planWeek(ctx));

  const c = chat(ctx, message);
  if (c) return c;
  // The goal planner below only understands English. In ru/az, say what the offline coach can do instead.
  if (lang !== "en") {
    const top = ordered(ctx)[0];
    return none(W.chat.fallback(top ? `${q(top.t.title)} (${top.why})` : null));
  }
  const g = goalPlan(ctx, message);
  if (g) return g;

  // A new goal: break it into tasks with the rule-based planner, sized to the time the user has.
  const p = planFor(message);
  if (!p.tasks.length) return none(`${p.intro}${ctx.open.length ? `\n\nMeanwhile, your most urgent task is ${q(ordered(ctx)[0].t.title)} (${ordered(ctx)[0].why}).` : ""}`);
  const fit = ctx.stats.minsLeft < 60 ? "\n\nYou don’t have much time left today, so I’ve set only the first task for today." : "";
  return {
    reply: `${p.intro}\n\n${p.outro}${fit}`,
    plan_title: "Suggested plan",
    tasks: p.tasks.map((t, i) => ({
      title: t.title,
      steps: t.steps.filter((x) => !x.later).map((x) => ({ title: x.text, minutes: x.min })),
      estimate_min: t.steps.filter((x) => !x.later).reduce((a, x) => a + x.min, 0) || 15,
      priority: t.prio === "High" ? "high" : t.prio === "Low" ? "low" : "medium",
      difficulty: "medium",
      when: i === 0 || (t.prio === "High" && ctx.stats.minsLeft >= 60) ? "today" : i === 1 ? "tomorrow" : "this_week",
      depends_on: [],
    })),
  };
}

/** A long-term goal ("learn Spanish in 3 months"): a paced routine with a first session today and checkpoints. */
function goalPlan(ctx: Ctx, message: string): CoachOutput | null {
  const m = message.trim().match(/\b(?:learn|master|get better at|improve(?: my)?|study|prepare for|practi[sc]e|get good at|become (?:fluent in|good at))\s+(.+?)(?:\s+(?:in|within|by|over)\s+(?:the\s+)?(?:next\s+)?(\d+|a|one|two|three|six)\s*(day|week|month|year)s?\b.*)?[.!?]*$/i);
  if (!m) return null;
  // A list of several things ("IELTS, German and homework") is a to-do list, not one long-term goal.
  if (/[,;]|\band\b|&/.test(m[1])) return null;
  const subject = m[1].replace(/\b(in|within|by)\s*$/i, "").trim().replace(/^(my|the|a|an)\s+/i, "").slice(0, 40);
  if (!subject || subject.split(/\s+/).length > 6) return null;
  const n = m[2] ? ({ a: 1, one: 1, two: 2, three: 3, six: 6 } as Record<string, number>)[m[2].toLowerCase()] ?? Number(m[2]) : 0;
  const unit = (m[3] ?? "").toLowerCase();
  const weeks = !n ? 8 : unit === "day" ? Math.max(1, Math.round(n / 7)) : unit === "week" ? n : unit === "month" ? Math.round(n * 4.3) : n * 52;
  const perWeek = weeks <= 4 ? 5 : weeks <= 13 ? 4 : 3;
  // Session length from how long this user really focuses (their average session), 15 to 60 minutes.
  const len = ctx.insights.avgSessionMin ? Math.min(60, Math.max(15, Math.round(ctx.insights.avgSessionMin / 5) * 5)) : 25;
  const hours = Math.round((weeks * perWeek * len) / 60);
  const Subject = subject.charAt(0).toUpperCase() + subject.slice(1);
  const checkpoint = Math.max(1, Math.min(4, Math.round(weeks / 3)));
  const avg = ctx.insights.focus7 ? Math.round(ctx.insights.focus7 / 7) : 0;
  return {
    reply: [
      `${n ? `${n} ${unit}${n === 1 ? "" : "s"} is about ${weeks} weeks.` : "Let’s give it 8 weeks to start."} With ${perWeek} sessions of ${len} minutes a week, that’s roughly ${hours} hours of focused practice: enough for real, visible progress.`,
      avg ? `You currently average about ${avg} minutes of focus a day, so this adds about ${Math.round((perWeek * len) / 7)} minutes a day.` : "",
      `I’ve set it up as four tasks: decide what success looks like, a first session today, the weekly routine, and a checkpoint in week ${checkpoint} to adjust the plan.`,
      `Next action: write one sentence describing what you want to be able to do in ${Subject} by the end. It takes 5 minutes.`,
    ].filter(Boolean).join("\n\n"),
    plan_title: `${Subject}: ${weeks}-week plan`.slice(0, 80),
    tasks: [
      { title: `Define my ${subject} goal`.slice(0, 160), steps: [{ title: "Write what you want to be able to do at the end", minutes: 5 }, { title: "Pick one main resource: a course, book or app", minutes: 10 }, { title: `Choose ${perWeek} fixed times a week for practice`, minutes: 5 }], estimate_min: 20, priority: "high", difficulty: "easy", when: "today", depends_on: [] },
      { title: `${Subject}: first practice session`.slice(0, 160), steps: [{ title: "Work through the first lesson or chapter", minutes: len }, { title: "Write down 3 things you learned", minutes: 5 }], estimate_min: len + 5, priority: "high", difficulty: "medium", when: ctx.stats.minsLeft >= 45 ? "today" : "tomorrow", depends_on: [0] },
      { title: `${Subject}: ${perWeek} sessions this week`.slice(0, 160), steps: Array.from({ length: perWeek }, (_, i) => ({ title: `Session ${i + 1}: practice`, minutes: len })), estimate_min: perWeek * len, priority: "medium", difficulty: "medium", when: "this_week", depends_on: [1] },
      { title: `${Subject}: week ${checkpoint} checkpoint`.slice(0, 160), steps: [{ title: "Test yourself on what you’ve covered", minutes: 20 }, { title: "Note what’s working and what isn’t", minutes: 5 }, { title: "Adjust the number or length of sessions", minutes: 5 }], estimate_min: 30, priority: "low", difficulty: "easy", when: "later", depends_on: [2] },
    ],
  };
}
