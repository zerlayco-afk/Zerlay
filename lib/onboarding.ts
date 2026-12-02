/** Onboarding questions and answer shapes (shared by the form, server actions, dashboard and AI). */

export const ROLES = [
  { id: "student", label: "Student" },
  { id: "professional", label: "Young professional" },
  { id: "entrepreneur", label: "Entrepreneur" },
  { id: "freelancer", label: "Freelancer" },
  { id: "other", label: "Something else" },
] as const;

export const CHALLENGES = [
  { id: "starting", label: "Getting started", tip: "Start with a 10-minute version of your task. Starting is the hard part; continuing is easier." },
  { id: "overwhelm", label: "Feeling overwhelmed", tip: "Ask the AI Coach to break your biggest task into steps. Only look at the first one." },
  { id: "procrastination", label: "Putting things off", tip: "Use Execution Mode: one task, one timer, no other decisions." },
  { id: "focus", label: "Losing focus", tip: "Try a 25-minute focus session with your phone in another room." },
  { id: "consistency", label: "Staying consistent", tip: "Keep your daily goal small. A streak of small days beats one big day." },
  { id: "planning", label: "Planning realistically", tip: "Add time estimates to tasks so your plan fits the hours you actually have." },
  { id: "deadlines", label: "Missing deadlines", tip: "Add due dates and check Upcoming every morning." },
] as const;

export const PRIORITIES = [
  { id: "studies", label: "Studies & exams" },
  { id: "career", label: "Work & career" },
  { id: "business", label: "My business or startup" },
  { id: "skills", label: "Learning new skills" },
  { id: "health", label: "Health & fitness" },
  { id: "personal", label: "Personal projects" },
  { id: "home", label: "Home & life admin" },
] as const;

export const HOURS = [
  { id: "morning", label: "Morning", range: "6:00–12:00" },
  { id: "afternoon", label: "Afternoon", range: "12:00–17:00" },
  { id: "evening", label: "Evening", range: "17:00–22:00" },
  { id: "night", label: "Late night", range: "22:00–2:00" },
] as const;

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export type Onboarding = {
  role?: (typeof ROLES)[number]["id"];
  goals?: string[];
  challenges?: (typeof CHALLENGES)[number]["id"][];
  workDays?: number[]; // 1 = Monday … 7 = Sunday
  dayStart?: string; // "HH:MM"
  dayEnd?: string;
  preferredHours?: (typeof HOURS)[number]["id"];
  priorities?: (typeof PRIORITIES)[number]["id"][];
  planStyle?: "light" | "detailed";
  skipped?: boolean;
};

/** Plain-text summary for the AI coach's context. */
export function describeOnboarding(o: Onboarding | null | undefined): string {
  if (!o || o.skipped || !Object.keys(o).length) return "The user hasn't shared their goals or preferences yet.";
  const label = <T extends { id: string; label: string }>(list: readonly T[], id?: string) => list.find((x) => x.id === id)?.label;
  const parts: string[] = [];
  if (o.role) parts.push(`Role: ${label(ROLES, o.role)}.`);
  if (o.goals?.length) parts.push(`Main goals: ${o.goals.join("; ")}.`);
  if (o.challenges?.length) parts.push(`Biggest challenges: ${o.challenges.map((c) => label(CHALLENGES, c)).join(", ")}.`);
  if (o.priorities?.length) parts.push(`Priorities: ${o.priorities.map((p) => label(PRIORITIES, p)).join(", ")}.`);
  if (o.workDays?.length) parts.push(`Usual working days: ${o.workDays.map((d) => WEEKDAYS[d - 1]).join(", ")}.`);
  if (o.dayStart && o.dayEnd) parts.push(`Typical day for work/study: ${o.dayStart}–${o.dayEnd}.`);
  if (o.preferredHours) parts.push(`Most productive: ${label(HOURS, o.preferredHours)}.`);
  if (o.planStyle) parts.push(`Prefers ${o.planStyle === "light" ? "short, light plans" : "detailed step-by-step plans"}.`);
  return parts.join(" ");
}
