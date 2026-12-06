/**
 * Demo planner for the assistant section. Runs entirely in the browser.
 * It is a small rule-based planner, not an AI model. It recognises common
 * student responsibilities and breaks them into small, timed steps.
 * Words and replies per language live in ./planner-text.
 */
import { PLANNER_TEXT, type Kind, type PlanLang, type PlannerText } from "./planner-text.ts";

export type { PlanLang };
export type Prio = "High" | "Medium" | "Low";
export type PlanStep = { text: string; min: number; later?: boolean };
export type PlanTask = { title: string; steps: PlanStep[]; prio: Prio };
export type Plan = { intro: string; tasks: PlanTask[]; outro: string };

const T = (lang: PlanLang = "en"): PlannerText => PLANNER_TEXT[lang] ?? PLANNER_TEXT.en;

export function fmt(min: number, lang: PlanLang = "en") {
  return T(lang).fmt(min);
}

/** Fits steps into the budget in priority order. Within a task, steps stay in order; leftover time goes to later tasks. */
function applyBudget(tasks: PlanTask[], budget: number, t: PlannerText): string {
  let used = 0;
  let moved = 0;
  for (const task of tasks) {
    let blocked = false; // steps within a task stay in order
    for (const s of task.steps) {
      s.later = false;
      if (!blocked && used + s.min <= budget) used += s.min;
      else { blocked = true; s.later = true; moved++; }
    }
  }
  return moved ? t.fits(t.fmt(used), t.fmt(budget), moved) : t.allFits(t.fmt(budget));
}

/** Re-plans an existing plan for a new time budget, e.g. "I only have 45 minutes tonight". */
export function refit(prev: Plan, input: string, lang: PlanLang = "en"): Plan | null {
  const t = T(lang);
  const budget = parseBudget(input, lang);
  if (!budget || !prev.tasks.length) return null;
  const tasks = prev.tasks.map((x) => ({ ...x, steps: x.steps.map((s) => ({ ...s, later: false })) }));
  const note = applyBudget(tasks, budget, t).trim();
  const firstStep = tasks[0].steps[0];
  return { intro: t.refitIntro(note), tasks, outro: t.refitOutro(firstStep.text, firstStep.min) };
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function parseBudget(text: string, lang: PlanLang = "en"): number | null {
  const b = T(lang).budget;
  const h = text.match(b.hours);
  const m = text.match(b.minutes);
  const half = b.half.test(text) ? 30 : null;
  const hour = b.hour.test(text) ? 60 : null;
  let total = 0;
  if (h) total += Math.round(parseFloat(h[1].replace(",", ".")) * 60);
  if (m) total += parseInt(m[1], 10);
  if (!total) total = half ?? hour ?? 0;
  if (!total) return null;
  if (!b.trigger.test(text)) return null;
  return Math.min(Math.max(total, 15), 600);
}

function splitClauses(text: string, t: PlannerText): string[] {
  return text
    .replace(t.joiners, ",")
    .split(t.split)
    .map((c) => c.trim())
    .filter((c) => c.replace(/[^\p{L}]/gu, "").length > 2);
}

function weekPlan(text: string, t: PlannerText): Plan {
  const prios: Prio[] = ["High", "High", "Medium", "Medium", "Low"];
  const subject = t.subjects.find(([, r]) => r.test(text))?.[0];
  return {
    intro: t.weekIntro,
    tasks: t.weekDays.map(([d, s, m], i) => ({ title: d, prio: prios[i], steps: [{ text: subject && i === t.weekSubjectDay ? `${s} (${subject})` : s, min: m }] })),
    outro: t.weekOutro,
  };
}

export function planFor(input: string, lang: PlanLang = "en"): Plan {
  const t = T(lang);
  const text = input.trim().slice(0, 400);
  if (!text) return { intro: "", tasks: [], outro: "" };
  if (t.week.test(text)) return weekPlan(text, t);

  const isKind = (s: string) => t.kindRules.some(([, r]) => r.test(s));
  const feeling = t.feeling.test(text);
  const budget = parseBudget(text, lang);
  const globalUrgent = t.urgent.test(text);

  const tasks: (PlanTask & { urgent: boolean; later: boolean })[] = [];
  for (const clause of splitClauses(text, t)) {
    if (t.feeling.test(clause) && !isKind(clause)) continue;
    if (!isKind(clause) && (parseBudget(clause, lang) !== null || t.shortTimeOnly.test(clause) && clause.split(/\s+/).length < 7)) continue;
    const kind: Kind = t.kindRules.find(([, r]) => r.test(clause))?.[0] ?? "generic";
    const subject = t.subjects.find(([, r]) => r.test(clause))?.[0];
    // the number word that appears first in the clause, e.g. "two chapters"
    const countHit = t.numbers
      .map(([r, n]) => [clause.search(r), n] as const)
      .filter(([at]) => at >= 0)
      .sort((x, y) => x[0] - y[0])[0];
    const count = kind === "reading" && countHit ? countHit[1] : 1;
    const steps = t.templates[kind].map(([s, m]) => ({ text: s, min: m }));

    for (let i = 1; i <= count && tasks.length < 5; i++) {
      let title: string;
      if (kind === "reading") title = t.chapter(subject, count > 1 || countHit ? i : null).trim();
      else if (kind === "generic" || kind === "personal") title = cap(clause.replace(t.lead, "")).slice(0, 42);
      else title = t.title(kind, subject);
      if (kind === "reading" && title === t.chapter(undefined, null)) title = cap(clause).slice(0, 42);
      tasks.push({ title, steps: steps.map((s) => ({ ...s })), prio: "Medium", urgent: t.urgent.test(clause), later: t.later.test(clause) });
    }
    if (tasks.length >= 5) break;
  }

  const vague = tasks.every((x) => x.title && !isKind(x.title)) && text.split(/\s+/).length < 3;
  if (!tasks.length || vague || t.greeting.test(text)) return { intro: t.ask, tasks: [], outro: "" };

  // Priorities: explicit urgency first, otherwise the first item leads.
  const anyUrgent = tasks.some((x) => x.urgent);
  tasks.forEach((x, i) => {
    if (x.later) x.prio = "Low";
    else if (x.urgent || (globalUrgent && !anyUrgent && i < 2) || (!anyUrgent && !globalUrgent && i === 0)) x.prio = "High";
  });
  const order: Record<Prio, number> = { High: 0, Medium: 1, Low: 2 };
  tasks.sort((a, b) => order[a.prio] - order[b.prio]);

  const fitNote = budget ? applyBudget(tasks, budget, t) : "";

  const first = tasks[0].steps[0];
  const totalMin = tasks.reduce((a, x) => a + x.steps.filter((s) => !s.later).reduce((b, s) => b + s.min, 0), 0);
  const intro = (feeling ? t.introFeeling : t.introPlain) + t.split1(tasks.length, t.fmt(totalMin)) + fitNote;
  const outro = t.outro(first.text, tasks[0].title, first.min);

  return { intro, tasks: tasks.map(({ title, steps, prio }) => ({ title, steps, prio })), outro };
}
