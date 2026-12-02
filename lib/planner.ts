/**
 * Demo planner for the assistant section. Runs entirely in the browser.
 * It is a small rule-based planner, not an AI model. It recognises common
 * student responsibilities and breaks them into small, timed steps.
 */

export type Prio = "High" | "Medium" | "Low";
export type PlanStep = { text: string; min: number; later?: boolean };
export type PlanTask = { title: string; steps: PlanStep[]; prio: Prio };
export type Plan = { intro: string; tasks: PlanTask[]; outro: string };

type Kind = "presentation" | "essay" | "exam" | "reading" | "homework" | "project" | "application" | "personal" | "generic";

const TEMPLATES: Record<Kind, [string, number][]> = {
  presentation: [["Write the key message and 3 main points", 15], ["Draft slide titles and content", 30], ["Add visuals and tidy the design", 20], ["Rehearse out loud twice", 15]],
  essay: [["Gather sources and save key quotes", 25], ["Write a one-paragraph outline", 15], ["Draft the introduction", 25], ["Draft the body paragraphs", 40], ["Edit and proofread", 20]],
  exam: [["List the topics and rate your confidence", 10], ["Review your weakest topic with active recall", 30], ["Do a set of practice questions", 30], ["Check answers and note mistakes", 15]],
  reading: [["Skim the headings and summary", 5], ["Read and highlight key points", 20], ["Write a 5-line summary", 10]],
  homework: [["Do the first three exercises", 25], ["Finish the remaining exercises", 30], ["Check your answers", 10]],
  project: [["Define what “done” looks like", 10], ["Split it into 3 milestones", 15], ["Complete the first milestone task", 40]],
  application: [["Read the requirements and note keywords", 10], ["Update your CV for this role", 30], ["Draft the cover letter", 30], ["Proofread and submit", 15]],
  personal: [["Set a timer and start the easiest part", 10], ["Finish the main part", 20], ["Wrap up and reset for tomorrow", 5]],
  generic: [["Write down what “done” looks like", 5], ["Do the first 15-minute chunk", 15], ["Review and decide the next step", 5]],
};

const KIND_RULES: [Kind, RegExp][] = [
  ["presentation", /\b(presentation|slides?|speech|pitch|talk)\b/i],
  ["essay", /\b(essay|paper|report|coursework|dissertation|thesis|write|writing|article review)\b/i],
  ["exam", /\b(exams?|tests?|quiz|revise|revision|mid-?terms?|finals?|study for)\b/i],
  ["reading", /\b(chapters?|read|reading|book|articles?)\b/i],
  ["homework", /\b(assignment|homework|problem set|exercises?|worksheet|maths?|calculus|algebra)\b/i],
  ["project", /\b(project|portfolio|app|website|prototype)\b/i],
  ["application", /\b(application|apply|cv|resume|cover letter|internship|job)\b/i],
  ["personal", /\b(clean|tidy|room|laundry|gym|workout|e-?mails?|inbox|chores|groceries|shopping)\b/i],
];

const SUBJECTS: [string, RegExp][] = [
  ["Maths", /\b(maths?|calculus|algebra|statistics|stats|geometry)\b/i],
  ["English", /\benglish|literature\b/i],
  ["History", /\bhistory\b/i],
  ["Biology", /\bbiology|bio\b/i],
  ["Chemistry", /\bchemistry|chem\b/i],
  ["Physics", /\bphysics\b/i],
  ["Geography", /\bgeography\b/i],
  ["Economics", /\beconomics|econ\b/i],
  ["Computer science", /\b(computer science|coding|programming|cs)\b/i],
  ["Spanish", /\bspanish\b/i],
  ["French", /\bfrench\b/i],
  ["German", /\bgerman\b/i],
  ["Psychology", /\bpsychology|psych\b/i],
  ["Business", /\bbusiness\b/i],
  ["Art", /\bart\b/i],
];

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5 };
const NOUN: Record<Kind, string> = {
  presentation: "presentation", essay: "essay", exam: "exam prep", reading: "reading", homework: "assignment",
  project: "project", application: "application", personal: "", generic: "",
};

const URGENT = /\b(today|tonight|tomorrow|asap|urgent|due soon|in the morning|first thing)\b/i;
const LATER = /\b(next week|later|eventually|this weekend|next month|someday)\b/i;
const FEELING = /\b(don'?t know where to start|overwhelm\w*|stress\w*|anxious|panic\w*|so much|too much|behind|procrastinat\w*|help)\b/i;
const WEEK = /\b(plan (my|the|this) week|my week|weekly plan|this week|week ahead)\b/i;

export function fmt(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Fits steps into the budget in priority order. Within a task, steps stay in order; leftover time goes to later tasks. */
function applyBudget(tasks: PlanTask[], budget: number): string {
  let used = 0;
  let moved = 0;
  for (const t of tasks) {
    let blocked = false; // steps within a task stay in order
    for (const s of t.steps) {
      s.later = false;
      if (!blocked && used + s.min <= budget) used += s.min;
      else { blocked = true; s.later = true; moved++; }
    }
  }
  return moved
    ? ` That fits ${fmt(used)} into your ${fmt(budget)}. I’ve moved ${moved} step${moved === 1 ? "" : "s"} to tomorrow.`
    : ` Everything fits in your ${fmt(budget)}.`;
}

/** Re-plans an existing plan for a new time budget, e.g. "I only have 45 minutes tonight". */
export function refit(prev: Plan, input: string): Plan | null {
  const budget = parseBudget(input);
  if (!budget || !prev.tasks.length) return null;
  const tasks = prev.tasks.map((t) => ({ ...t, steps: t.steps.map((s) => ({ ...s, later: false })) }));
  const note = applyBudget(tasks, budget).trim();
  const firstTask = tasks[0];
  return {
    intro: `No problem. Let’s fit tonight around your time. ${note}`,
    tasks,
    outro: `Focus on what’s left in today’s plan and let the rest wait. Start with “${firstTask.steps[0].text.toLowerCase()}” (${firstTask.steps[0].min} min).`,
  };
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function parseBudget(text: string): number | null {
  const h = text.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/i);
  const m = text.match(/(\d+)\s*(minutes?|mins?|m)\b/i);
  const half = /\bhalf an hour\b/i.test(text) ? 30 : null;
  const hour = /\b(an|one) hour\b/i.test(text) ? 60 : null;
  let total = 0;
  if (h) total += Math.round(parseFloat(h[1]) * 60);
  if (m) total += parseInt(m[1], 10);
  if (!total) total = half ?? hour ?? 0;
  if (!total) return null;
  if (!/\b(only|have|got|free|spare|available|left)\b/i.test(text)) return null;
  return Math.min(Math.max(total, 15), 600);
}

function splitClauses(text: string): string[] {
  return text
    .replace(/\b(i have|i've got|i got|i need to|i must|i should|need to|have to|got to|also|plus|then|as well as)\b/gi, ",")
    .split(/,|;|\n|\.|\band\b|&/i)
    .map((c) => c.trim())
    .filter((c) => c.replace(/[^a-z]/gi, "").length > 2);
}

function weekPlan(text: string): Plan {
  const days: [string, string, number, Prio][] = [
    ["Monday", "Review every deadline and pick your 3 priorities", 15, "High"],
    ["Tuesday", "Two focus sessions on the most urgent task", 50, "High"],
    ["Wednesday", "Catch up on readings and notes", 30, "Medium"],
    ["Thursday", "Work ahead on the next big assignment", 45, "Medium"],
    ["Friday", "Weekly review: what got done, what moves", 15, "Low"],
  ];
  const subject = SUBJECTS.find(([, r]) => r.test(text))?.[0];
  return {
    intro: "Here’s a balanced week. Big work goes early, and Friday is for catching your breath and reviewing.",
    tasks: days.map(([d, s, m, p]) => ({ title: d, prio: p, steps: [{ text: subject && d === "Tuesday" ? `${s} (${subject})` : s, min: m }] })),
    outro: "Start Monday with the 15-minute review. Once you know your priorities, the rest of the week gets easier. You can adjust this plan whenever you need.",
  };
}

export function planFor(input: string): Plan {
  const text = input.trim().slice(0, 400);
  if (!text) return { intro: "", tasks: [], outro: "" };
  if (WEEK.test(text)) return weekPlan(text);

  const feeling = FEELING.test(text);
  const budget = parseBudget(text);
  const globalUrgent = URGENT.test(text);

  const tasks: (PlanTask & { urgent: boolean; later: boolean })[] = [];
  for (const clause of splitClauses(text)) {
    if (FEELING.test(clause) && !KIND_RULES.some(([, r]) => r.test(clause))) continue;
    if (!KIND_RULES.some(([, r]) => r.test(clause)) && (parseBudget(clause) !== null || /\b(only have|i only|tonight|today)\b/i.test(clause) && clause.split(/\s+/).length < 7)) continue;
    const kind = KIND_RULES.find(([, r]) => r.test(clause))?.[0] ?? "generic";
    const subject = SUBJECTS.find(([, r]) => r.test(clause))?.[0];
    const countWord = clause.match(/\b(one|two|three|four|five|[1-5])\b/i)?.[1]?.toLowerCase();
    const count = kind === "reading" && countWord ? NUMBERS[countWord] : 1;
    const steps = TEMPLATES[kind].map(([t, m]) => ({ text: t, min: m }));

    for (let i = 1; i <= count && tasks.length < 5; i++) {
      let title: string;
      if (kind === "reading") title = `${subject ? `${subject} chapter` : "Chapter"}${count > 1 || countWord ? ` ${i}` : ""}`.trim();
      else if (kind === "generic" || kind === "personal") title = cap(clause.replace(/^(to|a|an|the|my)\s+/i, "")).slice(0, 42);
      else title = subject ? `${subject} ${NOUN[kind]}` : cap(NOUN[kind]);
      if (kind === "reading" && title === "Chapter") title = cap(clause).slice(0, 42);
      tasks.push({ title, steps: steps.map((s) => ({ ...s })), prio: "Medium", urgent: URGENT.test(clause), later: LATER.test(clause) });
    }
    if (tasks.length >= 5) break;
  }

  const vague = tasks.every((t) => t.title && !KIND_RULES.some(([, r]) => r.test(t.title))) && text.split(/\s+/).length < 3;
  if (!tasks.length || vague || /^(hi|hello|hey|yo|thanks|thank you|ok|okay)\b/i.test(text)) {
    return {
      intro: "Tell me what’s on your plate, like assignments, deadlines or anything you keep putting off, and I’ll turn it into small, timed steps.",
      tasks: [],
      outro: "",
    };
  }

  // Priorities: explicit urgency first, otherwise the first item leads.
  const anyUrgent = tasks.some((t) => t.urgent);
  tasks.forEach((t, i) => {
    if (t.later) t.prio = "Low";
    else if (t.urgent || (globalUrgent && !anyUrgent && i < 2) || (!anyUrgent && !globalUrgent && i === 0)) t.prio = "High";
  });
  const order: Record<Prio, number> = { High: 0, Medium: 1, Low: 2 };
  tasks.sort((a, b) => order[a.prio] - order[b.prio]);

  const fitNote = budget ? applyBudget(tasks, budget) : "";

  const first = tasks[0].steps[0];
  const totalMin = tasks.reduce((a, t) => a + t.steps.filter((s) => !s.later).reduce((b, s) => b + s.min, 0), 0);
  const n = tasks.length;
  const intro =
    (feeling ? "That’s a lot at once, and it’s okay to feel stuck. Let’s make it manageable. " : "Got it. Let’s organise everything. ") +
    `I’ve split ${n === 1 ? "this" : `your ${n} responsibilities`} into small steps: about ${fmt(totalMin)} of focus.` +
    fitNote;
  const outro = `One step at a time. Start with “${first.text.toLowerCase()}” for ${tasks[0].title.toLowerCase()} (${first.min} min). You can adjust this plan whenever you need.`;

  return { intro, tasks: tasks.map(({ title, steps, prio }) => ({ title, steps, prio })), outro };
}
