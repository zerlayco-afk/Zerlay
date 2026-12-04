import { planFor } from "@/lib/planner";
import { addDays } from "./time";
import type { CoachOutput, CoachContext, OpenTask } from "./ai";

/**
 * The coach without an AI key: deterministic rules over the user's real tasks, deadlines, steps and focus history.
 * It never invents data. Every task, time and number in a reply comes from the context.
 */

type Ctx = Pick<CoachContext, "today" | "localTime" | "open" | "insights" | "done" | "stats" | "weekly" | "prefs">;

const remaining = (t: OpenTask) => Math.max(10, (t.est ?? 30) - t.spent);
const nextStep = (t: OpenTask) => t.steps.find((s) => !s.done)?.title ?? null;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const hh = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const q = (s: string) => `“${s}”`;

/** Urgency score with a human reason, used for every ordering below. */
export function rank(t: OpenTask, today: string): { score: number; why: string } {
  const prio = t.priority === "high" ? 30 : t.priority === "medium" ? 15 : 0;
  if (t.due && t.due < today) { const d = daysBetween(t.due, today); return { score: 100 + d * 5 + prio, why: `overdue by ${plural(d, "day")}` }; }
  if (t.due === today) return { score: 80 + prio, why: t.priority === "high" ? "due today and high priority" : "due today" };
  if (t.due) {
    const d = daysBetween(today, t.due);
    if (d <= 7) return { score: 60 - d * 5 + prio, why: d === 1 ? "due tomorrow" : `due in ${d} days${t.est && t.est >= 45 ? `, and it needs about ${t.est} min, so start early` : ""}` };
  }
  if (t.priority === "high") return { score: 35, why: "high priority" };
  if (remaining(t) <= 15) return { score: 20, why: `a quick win, about ${remaining(t)} min` };
  return { score: 10 + prio - Math.min(10, t.ageDays), why: t.ageDays >= 7 ? `open for ${t.ageDays} days` : "no deadline yet" };
}

const ordered = (ctx: Ctx) => [...ctx.open].map((t) => ({ t, ...rank(t, ctx.today) })).sort((a, b) => b.score - a.score);

function startLine(t: OpenTask) {
  const s = nextStep(t);
  return s ? `Open ${q(t.title)} in Execution Mode and do ${q(s)}.` : `Open ${q(t.title)} in Execution Mode and work on it for one 25-minute session.`;
}

function bestHourNote(ctx: Ctx, nowMin: number) {
  const later = ctx.insights.bestHours.find((h) => h * 60 > nowMin);
  return later !== undefined ? `You usually focus best around ${hh(later * 60)}. If you can, save the hardest block for then.` : "";
}

/** A timed plan for the rest of today, built only from real open tasks. */
function planDay(ctx: Ctx, light = false): string {
  const s = ctx.stats;
  if (!ctx.open.length) return "You have no open tasks. Add the one thing you need to get done today, and I’ll turn it into steps.";
  const [h, m] = ctx.localTime.split(":").map(Number);
  const [sh, sm] = ctx.prefs.dayStart.split(":").map(Number);
  const early = h * 60 + m < sh * 60 + sm;
  let clock = early ? sh * 60 + sm : Math.ceil((h * 60 + m + 5) / 5) * 5;
  if (s.minsLeft < 15) {
    const top = ordered(ctx)[0];
    return `Your working day is over (it ends at ${ctx.prefs.dayEnd}). Rest now. Tomorrow, start with ${q(top.t.title)} (${top.why}).${nextStep(top.t) ? ` First step: ${nextStep(top.t)}.` : ""}`;
  }
  // A light plan keeps to about three blocks; a detailed one fills the time left.
  const budget = light ? Math.min(s.minsLeft, 150) : s.minsLeft;
  const rows: string[] = [];
  const later: string[] = [];
  let used = 0, sinceBreak = 0;
  const queue = ordered(ctx);
  for (const { t, why } of queue) {
    const need = Math.min(remaining(t), 90);
    if (used + need > budget || (light && rows.filter((r) => !r.endsWith("Break")).length >= 3)) { later.push(t.title); continue; }
    if (sinceBreak >= 50) { rows.push(`${hh(clock)}–${hh(clock + 10)} Break`); clock += 10; used += 10; sinceBreak = 0; }
    const step = nextStep(t);
    rows.push(`${hh(clock)}–${hh(clock + need)} ${t.title}${step ? `: ${step}` : ""} (${why})`);
    clock += need; used += need; sinceBreak += need;
  }
  if (!rows.length) {
    const top = queue[0];
    return `You have about ${s.minsLeft} minutes left today, less than your next task needs. Do one 25-minute session on ${q(top.t.title)} (${top.why}) and move the rest to tomorrow.\n\nNext action: ${startLine(top.t)}`;
  }
  const avg = ctx.insights.focus7 / 7;
  const heavy = avg >= 5 && used > avg * 3 && used > 120;
  return [
    s.plannedMin > s.minsLeft
      ? `Today’s due and overdue work needs about ${s.plannedMin} minutes, but you have about ${s.minsLeft} left. Here’s what fits, most urgent first:`
      : early ? `Your day starts at ${ctx.prefs.dayStart}. Here’s a plan, most urgent first:` : `Here’s a plan for the time left today (until ${ctx.prefs.dayEnd}), most urgent first:`,
    rows.map((r, i) => `${i + 1}. ${r}`).join("\n"),
    later.length ? `${light ? "Later, if you have energy" : "Move to tomorrow"}: ${list(later.slice(0, 4))}${later.length > 4 ? ` and ${later.length - 4} more` : ""}.` : "",
    heavy ? `That’s more focus than your recent average of about ${Math.round(avg)} minutes a day. If it feels like too much, stop after the first two blocks: that still counts.` : "",
    bestHourNote(ctx, h * 60 + m).trim(),
    `Next action: ${startLine(queue[0].t)}`,
  ].filter(Boolean).join("\n\n");
}

function prioritize(ctx: Ctx): string {
  const top = ordered(ctx).slice(0, 3);
  if (!top.length) return "You have no open tasks to prioritise. Add what’s on your mind and I’ll sort it.";
  const words = ["First", "Second", "Third"];
  const rest = ctx.open.length - top.length;
  return [
    top.map((x, i) => `${i + 1}. ${words[i]}: ${x.t.title}, because it’s ${x.why}.${nextStep(x.t) ? ` Next step: ${nextStep(x.t)}.` : ""}`).join("\n"),
    rest > 0 ? `The other ${plural(rest, "task")} can wait until these are done.` : "",
    ctx.insights.stuck.length ? `${q(ctx.insights.stuck[0])} has been sitting for a while. Shrink it to one 10-minute step, or drop it if it no longer matters.` : "",
    `Next action: ${startLine(top[0].t)}`,
  ].filter(Boolean).join("\n\n");
}

function behind(ctx: Ctx): string {
  const o = ordered(ctx);
  if (!o.length) return "Nothing is open, so you’re not behind. Take a breather, or add tomorrow’s first task now.";
  const keep = o[0];
  const move = o.slice(1).filter((x) => x.t.due && x.t.due <= ctx.today).map((x) => x.t.title);
  const shrink = remaining(keep.t) > 45;
  return [
    `No guilt, let’s recalculate. Keep one thing: ${q(keep.t.title)} (${keep.why}).`,
    shrink ? `It needs about ${remaining(keep.t)} minutes. Shrink today’s goal to one 25-minute session on it; that’s enough to stay on track.` : `It needs about ${remaining(keep.t)} minutes, so it still fits today.`,
    move.length ? `Move to tomorrow: ${list(move.slice(0, 4))}. Change their due dates in Tasks so today’s list is honest.` : "",
    ctx.insights.freezes ? `Your streak is protected by ${plural(ctx.insights.freezes, "Streak Freeze")} if today slips completely.` : "",
    `Next action: ${startLine(keep.t)}`,
  ].filter(Boolean).join("\n\n");
}

function report(ctx: Ctx): string {
  const s = ctx.stats;
  const tomorrow = ordered(ctx)[0];
  return [
    s.doneToday ? `Today you finished ${plural(s.doneToday, "task")}: ${list(ctx.done.slice(0, 5))}${ctx.done.length > 5 ? " and more" : ""}.` : "You didn’t finish a task today.",
    `Focus: ${s.focusMin} minutes. Still open: ${s.pending}${s.overdue ? ` (${s.overdue} overdue)` : ""}. This week: ${plural(s.weekDone, "task")} done.`,
    ctx.insights.bet?.status === "active" ? `Focus Bet: ${ctx.insights.bet.done} of ${ctx.insights.bet.target} sessions. ${ctx.insights.bet.target - ctx.insights.bet.done} to go.` : "",
    tomorrow ? `Tomorrow, start with ${q(tomorrow.t.title)} (${tomorrow.why})${nextStep(tomorrow.t) ? `: ${nextStep(tomorrow.t)}` : ""}. Decide it now so you can begin without thinking.` : "Tomorrow, start by adding the one thing that matters most.",
  ].filter(Boolean).join("\n\n");
}

function weeklyReview(ctx: Ctx): string {
  const w = ctx.weekly;
  const done = w.reduce((a, d) => a + d.done, 0);
  const focus = w.reduce((a, d) => a + d.focus_min, 0);
  const active = w.filter((d) => d.done || d.focus_min).length;
  const best = [...w].sort((a, b) => b.focus_min + b.done * 25 - (a.focus_min + a.done * 25))[0];
  const zero = w.filter((d) => !d.done && !d.focus_min).map((d) => new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }));
  const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const tips: string[] = [];
  if (active < 4) tips.push("Be active on more days, even with one 10-minute session. Consistency beats long sessions.");
  if (ctx.stats.overdue) tips.push(`Clear or reschedule the ${plural(ctx.stats.overdue, "overdue task")} first; they drain focus.`);
  if (ctx.insights.stuck.length) tips.push(`Split or drop ${q(ctx.insights.stuck[0])}: it has been open for a long time.`);
  if (ctx.insights.avgSessionMin && ctx.insights.avgSessionMin < 20) tips.push("Your sessions average under 20 minutes. Try one 25-minute session a day for deeper work.");
  if (ctx.insights.bestHours.length) tips.push(`Protect ${hh(ctx.insights.bestHours[0] * 60)} for your hardest task: that’s when you focus best.`);
  if (!tips.length) tips.push("Keep the rhythm, and plan Monday’s first task before the weekend ends.");
  return [
    `Your last 7 days: ${plural(done, "task")} completed and ${focus} minutes of focus across ${plural(ctx.insights.sessions7, "session")}, active on ${active} of 7 days.`,
    best && (best.done || best.focus_min) ? `Strongest day: ${dayName(best.day)} (${plural(best.done, "task")}, ${best.focus_min} min focus).` : "",
    zero.length && zero.length < 7 ? `Quiet days: ${list(zero)}.` : "",
    `For next week:\n${tips.slice(0, 3).map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
}

function planWeek(ctx: Ctx): string {
  if (!ctx.open.length) return "You have no open tasks. Tell me your goals for the week and I’ll break them into tasks.";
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
    load.get(day)!.push(`${t.title} (${need} min)`);
    mins.set(day, mins.get(day)! + need);
  }
  const dayName = (d: string) => d === ctx.today ? "Today" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  return [
    `Here’s your week, keeping each day to about ${cap} minutes (based on your recent focus):`,
    days.filter((d) => load.get(d)!.length).map((d) => `${dayName(d)}: ${load.get(d)!.join("; ")}`).join("\n"),
    "Deadlines are kept; everything else is spread out so no day is overloaded.",
    `Next action: ${startLine(ordered(ctx)[0].t)}`,
  ].join("\n\n");
}

/** Finds an open task the user named in their message. */
function mentioned(ctx: Ctx, message: string) {
  const m = message.toLowerCase();
  let best: { t: OpenTask; hits: number } | null = null;
  for (const t of ctx.open) {
    const words = t.title.toLowerCase().split(/[^a-z0-9а-яё]+/i).filter((w) => w.length > 3);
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

  if (/\b(procrastinat|can'?t start|cannot start|can'?t focus|stuck|lazy|no motivation|unmotivated|distract|overwhelm)/.test(m)) {
    if (!top) return none("Starting is the hardest part. Write down the one thing you need to do, then do only its first two minutes. I’ll help you break it down: tell me what it is.");
    const step = nextStep(top.t);
    return none([
      "That’s normal, and the fix is to make the start tiny.",
      `Take ${q(top.t.title)} (${top.why}). ${step ? `Do only this: ${q(step)}.` : "Do only the first two minutes: open it and write one line."}`,
      "Start a 10-minute focus session. When the timer ends you can stop, guilt-free, and you’ll have earned XP. Most people keep going.",
      ctx.insights.stuck.includes(top.t.title) ? "It has been open a while, so if it still feels heavy, ask me to break it into smaller steps." : "",
    ].filter(Boolean).join("\n\n"));
  }
  if (/\b(tired|exhausted|burn(ed|t)? ?out|sleepy|sick|no energy|drained)/.test(m)) {
    const easy = o.find((x) => x.t.difficulty === "easy" || remaining(x.t) <= 15) ?? top;
    return none([
      "Then today is about protecting the streak, not doing everything.",
      easy ? `Pick one light thing: ${q(easy.t.title)} (about ${remaining(easy.t)} min).` : "Pick one light thing that takes 10 minutes.",
      "Do one 10-minute session, then rest properly. Rest is part of the plan.",
      ctx.insights.freezes ? `You also hold ${plural(ctx.insights.freezes, "Streak Freeze")} if you need the whole day off.` : "",
    ].filter(Boolean).join("\n\n"));
  }
  if (/\b(what (should|do|can) i (do|start|work)|what('?s| is) next|where (do|should) i start|next task|what now)\b/.test(m)) {
    if (!top) return none("Nothing is open. What’s the one thing you need to get done today? Tell me and I’ll turn it into steps.");
    return none(`Do ${q(top.t.title)} next. It’s ${top.why}.${o[1] ? ` After that: ${q(o[1].t.title)} (${o[1].why}).` : ""}\n\nNext action: ${startLine(top.t)}`);
  }
  if (/\b(plan|schedule|organi[sz]e)\b.*\b(today|day)\b|\bplan my day\b/.test(m)) return none(planDay(ctx, ctx.prefs.light));
  if (/\b(prioriti[sz]e|priority|most important|order)\b/.test(m)) return none(prioritize(ctx));
  if (/\b(behind|late|missed|fell off|falling)\b/.test(m)) return none(behind(ctx));
  if (/\b(week|weekly)\b/.test(m) && /\bplan\b/.test(m)) return none(planWeek(ctx));
  if (/\b(xp|level|points|streak|freeze|bet)\b/.test(m)) {
    const b = ctx.insights.bet;
    return none([
      `XP comes from finished focus sessions of 10+ minutes; ticking tasks off pays no XP. You have ${ctx.insights.xpBalance} XP to spend.`,
      b ? `Your Focus Bet: ${b.done} of ${b.target} sessions this week (${b.status}).` : "You can stake XP on a Focus Bet on the XP page: hit your weekly session target and get double back.",
      ctx.insights.freezes ? `You hold ${plural(ctx.insights.freezes, "Streak Freeze")}, used automatically if you miss a day.` : "A Streak Freeze (on the XP page) covers one missed day automatically.",
      top ? `Fastest XP right now: a 25-minute session on ${q(top.t.title)}.` : "",
    ].filter(Boolean).join("\n\n"));
  }

  // The user named one of their own tasks: give its steps and how to start.
  const t = mentioned(ctx, message);
  if (t) {
    const r = rank(t, ctx.today);
    const open = t.steps.filter((s) => !s.done);
    if (open.length) return none(`${q(t.title)} is ${r.why}. Remaining steps:\n${open.slice(0, 6).map((s, i) => `${i + 1}. ${s.title}`).join("\n")}\n\nNext action: ${startLine(t)}`);
    const p = planFor(t.title);
    if (p.tasks.length) {
      const steps = p.tasks[0].steps.filter((x) => !x.later).slice(0, 5);
      return {
        reply: `${q(t.title)} is ${r.why}. Here’s a way to break it down. Add the steps and work through them one session at a time.`,
        plan_title: `Steps for ${t.title}`.slice(0, 80),
        tasks: [{ title: t.title, steps: steps.map((x) => `${x.text} (${x.min} min)`), estimate_min: steps.reduce((a, x) => a + x.min, 0) || 25, priority: t.priority, difficulty: "medium", when: r.score >= 80 ? "today" : "this_week", depends_on: [] }],
      };
    }
  }
  return null;
}

export function offlinePlan(message: string, ctx: Ctx, kind?: string): CoachOutput {
  const none = (reply: string): CoachOutput => ({ reply, plan_title: "", tasks: [] });
  if (kind === "report") return none(report(ctx));
  if (kind === "weekly_review") return none(weeklyReview(ctx));
  if (kind === "plan_day") return none(planDay(ctx, ctx.prefs.light));
  if (kind === "prioritize") return none(prioritize(ctx));
  if (kind === "behind") return none(behind(ctx));
  if (kind === "plan_week") return none(planWeek(ctx));

  const c = chat(ctx, message);
  if (c) return c;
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
      steps: t.steps.filter((x) => !x.later).map((x) => `${x.text} (${x.min} min)`),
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
  const hours = Math.round((weeks * perWeek * 25) / 60);
  const Subject = subject.charAt(0).toUpperCase() + subject.slice(1);
  const checkpoint = Math.max(1, Math.min(4, Math.round(weeks / 3)));
  const avg = ctx.insights.focus7 ? Math.round(ctx.insights.focus7 / 7) : 0;
  return {
    reply: [
      `${n ? `${n} ${unit}${n === 1 ? "" : "s"} is about ${weeks} weeks.` : "Let’s give it 8 weeks to start."} With ${perWeek} sessions of 25 minutes a week, that’s roughly ${hours} hours of focused practice: enough for real, visible progress.`,
      avg ? `You currently average about ${avg} minutes of focus a day, so this adds about ${Math.round((perWeek * 25) / 7)} minutes a day.` : "",
      `I’ve set it up as four tasks: decide what success looks like, a first session today, the weekly routine, and a checkpoint in week ${checkpoint} to adjust the plan.`,
      `Next action: write one sentence describing what you want to be able to do in ${Subject} by the end. It takes 5 minutes.`,
    ].filter(Boolean).join("\n\n"),
    plan_title: `${Subject}: ${weeks}-week plan`.slice(0, 80),
    tasks: [
      { title: `Define my ${subject} goal`.slice(0, 160), steps: ["Write what you want to be able to do at the end (5 min)", "Pick one main resource: a course, book or app (10 min)", `Choose ${perWeek} fixed times a week for practice (5 min)`], estimate_min: 20, priority: "high", difficulty: "easy", when: "today", depends_on: [] },
      { title: `${Subject}: first practice session`.slice(0, 160), steps: ["Start a 25-minute focus session", "Work through the first lesson or chapter", "Write down 3 things you learned"], estimate_min: 30, priority: "high", difficulty: "medium", when: ctx.stats.minsLeft >= 45 ? "today" : "tomorrow", depends_on: [0] },
      { title: `${Subject}: ${perWeek} sessions this week`.slice(0, 160), steps: Array.from({ length: perWeek }, (_, i) => `Session ${i + 1}: 25 minutes of practice`), estimate_min: perWeek * 25, priority: "medium", difficulty: "medium", when: "this_week", depends_on: [1] },
      { title: `${Subject}: week ${checkpoint} checkpoint`.slice(0, 160), steps: ["Test yourself on what you’ve covered (20 min)", "Note what’s working and what isn’t (5 min)", "Adjust the number or length of sessions (5 min)"], estimate_min: 30, priority: "low", difficulty: "easy", when: "later", depends_on: [2] },
    ],
  };
}
