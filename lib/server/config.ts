import "server-only";
import { sql } from "./db";

export type Tier = "free" | "silver" | "gold" | "diamond";
export const TIERS: Tier[] = ["free", "silver", "gold", "diamond"];
export const tierRank = (t: Tier) => TIERS.indexOf(t);

/** How long one paid period lasts. */
export type BillingInterval = "month" | "half_year" | "year";
export const INTERVALS: BillingInterval[] = ["month", "half_year", "year"];

/** Students who are active members of a teacher's class on ZERLAY pay this much less (percent). */
export const STUDENT_DISCOUNT_PCT = 10;

export type Feature =
  | "ai_planning" | "ai_prioritization" | "weekly_reports" | "advanced_categories" | "custom_themes"
  | "detailed_stats" | "ai_coach_advanced" | "execution_mode" | "ai_long_plans" | "schedule_optimization"
  | "advanced_analytics" | "unlimited_projects" | "custom_recurrence" | "ai_recommendations"
  | "multi_goal" | "long_term_planning" | "insights" | "early_access"
  // study
  | "study_plans" | "doc_tests" | "tutor_advanced" | "weak_topics" | "adaptive_revision";

export type Plan = {
  tier: Tier;
  name: string;
  tagline: string;
  priceMonthly: number; // USD (Stripe)
  priceHalfYear: number;
  priceYearly: number;
  localPriceMonthly: number; // PAYMENT_CURRENCY (AZN by default), used by Epoint / PASHA Bank / sandbox
  localPriceHalfYear: number;
  localPriceYearly: number;
  aiDaily: number;
  maxProjects: number | null; // null = unlimited
  analyticsDays: number;
  testsWeekly: number;  // practice tests a user can create in any 7 days (fair-use cap on the top plan)
  planDays: number;     // how many days ahead an exam study plan can schedule
  features: Feature[];
  highlights: string[];
};

const free: Feature[] = [];
const silver: Feature[] = [...free, "study_plans", "ai_planning", "ai_prioritization", "weekly_reports", "advanced_categories", "custom_themes", "detailed_stats"];
const gold: Feature[] = [...silver, "doc_tests", "tutor_advanced", "weak_topics", "adaptive_revision", "ai_coach_advanced", "execution_mode", "ai_long_plans", "schedule_optimization", "advanced_analytics", "unlimited_projects", "custom_recurrence", "ai_recommendations"];
const diamond: Feature[] = [...gold, "multi_goal", "long_term_planning", "insights", "early_access"];

export const DEFAULT_PLANS: Record<Tier, Plan> = {
  free: {
    tier: "free", name: "Free", tagline: "For everyone starting their productivity journey.",
    priceMonthly: 0, priceHalfYear: 0, priceYearly: 0, localPriceMonthly: 0, localPriceHalfYear: 0, localPriceYearly: 0, aiDaily: 5, maxProjects: 3, analyticsDays: 7, testsWeekly: 3, planDays: 30, features: free,
    highlights: ["Basic task management", "5 AI requests daily", "Basic AI task breakdown", "Daily dashboard", "Basic XP and levelling", "Standard achievements", "Basic focus timer", "Basic productivity analytics", "Selected challenges", "3 practice tests a week", "Flashcards and join classes", "Basic exam prep"],
  },
  silver: {
    tier: "silver", name: "Silver", tagline: "For users who want to improve consistency.",
    priceMonthly: 2.99, priceHalfYear: 14.49, priceYearly: 24.99, localPriceMonthly: 4.99, localPriceHalfYear: 23.99, localPriceYearly: 41.99, aiDaily: 20, maxProjects: 10, analyticsDays: 30, testsWeekly: 15, planDays: 30, features: silver,
    highlights: ["20 AI requests daily", "Personalised daily planning", "AI task prioritisation", "Weekly productivity reports", "Advanced task categorisation", "Custom themes", "Detailed statistics", "Additional challenges", "15 practice tests a week", "Personalised exam study plans", "Silver profile badge"],
  },
  gold: {
    tier: "gold", name: "Gold", tagline: "For ambitious students, professionals and entrepreneurs.",
    priceMonthly: 5.99, priceHalfYear: 28.99, priceYearly: 49.99, localPriceMonthly: 9.99, localPriceHalfYear: 47.99, localPriceYearly: 84.99, aiDaily: 60, maxProjects: null, analyticsDays: 365, testsWeekly: 50, planDays: 60, features: gold,
    highlights: ["60 AI requests daily", "Advanced AI Accountability Coach", "Adaptive Execution Mode", "AI weekly and monthly plans", "Smart schedule optimisation", "Advanced productivity analytics", "Unlimited active projects", "Custom recurring workflows", "Personalised AI recommendations", "Exclusive Gold achievements and themes", "Tests from PDFs, notes and text", "Advanced tutor and weak-topic analysis", "Adaptive revision", "Gold profile badge"],
  },
  diamond: {
    tier: "diamond", name: "Diamond", tagline: "For users who want the complete ZERLAY experience.",
    priceMonthly: 11.99, priceHalfYear: 56.99, priceYearly: 99.99, localPriceMonthly: 19.99, localPriceHalfYear: 94.99, localPriceYearly: 169.99, aiDaily: 150, maxProjects: null, analyticsDays: 3650, testsWeekly: 200, planDays: 120, features: diamond,
    highlights: ["150 AI requests daily", "Advanced personalised AI coaching", "Multi-goal optimisation", "Long-term AI planning", "Advanced productivity insights", "Priority access to new features", "Exclusive Diamond themes and animations", "Premium challenges", "Early access to experimental features", "Long-term exam planning (up to 120 days)", "Diamond profile badge"],
  },
};

/** Free limits for teachers without ZERLAY EDU. Existing larger classes are kept. */
export const TEACHER_FREE = { maxClasses: 3, maxStudents: 40 };
/** Limits for teachers whose school has ZERLAY EDU (free trial, or arranged with the ZERLAY team). */
export const TEACHER_EDU = { maxClasses: 30, maxStudents: 200 };
export const EDU_TRIAL_DAYS = 30;
export const SCHOOL_MAX_TEACHERS = 50;

/** ZERLAY EDU tiers shown on the pricing page (price on request; schools start with a free trial). Tiers by student count. */
export const EDU_TIERS = [
  { id: "classroom", name: "Classroom", students: "Up to 40 students", points: ["Up to 30 classes per teacher", "Homework, feedback and class stats", "CSV export"] },
  { id: "department", name: "Department", students: "Up to 300 students", points: ["Everything in Classroom", "Several teachers", "Shared class templates"] },
  { id: "school", name: "School", students: "300+ students", points: ["Everything in Department", "School-wide reports", "Onboarding help"] },
] as const;

/** Rows of the public comparison table, read from the plan config so the page and the server agree. */
export type CompareRow = { label: string; value: (p: Plan) => string | boolean };
const unl = (n: number | null, u = "Unlimited") => (n === null ? u : String(n));
export const COMPARE_ROWS: CompareRow[] = [
  { label: "AI requests per day", value: (p) => String(p.aiDaily) },
  { label: "Task management, XP, levels, streaks", value: () => true },
  { label: "AI task breakdown", value: () => true },
  { label: "Personalised daily planning", value: (p) => p.features.includes("ai_planning") },
  { label: "AI task prioritisation", value: (p) => p.features.includes("ai_prioritization") },
  { label: "Weekly productivity reports", value: (p) => p.features.includes("weekly_reports") },
  { label: "Active projects", value: (p) => unl(p.maxProjects) },
  { label: "Analytics history", value: (p) => (p.analyticsDays >= 3650 ? "Full history" : p.analyticsDays >= 365 ? "1 year" : `${p.analyticsDays} days`) },
  { label: "Adaptive Execution Mode", value: (p) => p.features.includes("execution_mode") },
  { label: "AI weekly & monthly plans", value: (p) => p.features.includes("ai_long_plans") },
  { label: "Custom recurring workflows", value: (p) => p.features.includes("custom_recurrence") },
  { label: "Multi-goal & long-term AI planning", value: (p) => p.features.includes("multi_goal") },
  { label: "Flashcards, AI tutor, joining classes", value: () => true },
  { label: "Practice tests per week", value: (p) => String(p.testsWeekly) },
  { label: "Exam prep: countdown, readiness, reminders", value: () => true },
  { label: "Personalised exam plans (level, minutes per day)", value: (p) => p.features.includes("study_plans") },
  { label: "Exam plan length", value: (p) => `${p.planDays} days` },
  { label: "Tests from PDFs, notes and pasted text", value: (p) => p.features.includes("doc_tests") },
  { label: "Advanced tutor (advanced level, practice, what next)", value: (p) => p.features.includes("tutor_advanced") },
  { label: "Weak-topic analysis and tests", value: (p) => p.features.includes("weak_topics") },
  { label: "Adaptive revision (rebalance missed days)", value: (p) => p.features.includes("adaptive_revision") },
  { label: "Exclusive themes", value: (p) => (p.tier === "free" ? false : p.name) },
  { label: "Premium challenges", value: (p) => ({ free: "Selected", silver: "More", gold: "More", diamond: "All" })[p.tier] },
];

/**
 * XP is earned by finished focus sessions. A session pays the XP of the longest tier its planned
 * length reaches, and only when the full timer ran on the server. Ticking tasks never pays XP.
 */
export type XpRules = {
  focusTier1Min: number; focusTier1Xp: number;
  focusTier2Min: number; focusTier2Xp: number;
  focusTier3Min: number; focusTier3Xp: number;
  focusTier4Min: number; focusTier4Xp: number;
  focusTier5Min: number; focusTier5Xp: number;
  focusXpPerDay: number;       // max rewarded focus sessions per day
  dailyBonus: number; weeklyGoal: number; streak7: number;
  projectComplete: number;     // finishing a project (once per project)
  projectMinTasks: number;     // a project needs at least this many focused tasks to earn XP
  projectXpPerDay: number;     // max project completions rewarded per day
  taskFocusEasy: number;       // minutes of focus a task needs to count toward goals and achievements, by difficulty
  taskFocusMedium: number;
  taskFocusDifficult: number;
  taskFocusPercent: number;    // share of that target that must be focused
  freezePrice: number;         // XP price of one Streak Freeze
  freezeMax: number;           // how many freezes a user can hold
  betMinStake: number; betMaxStake: number;   // Focus Bet stake range (XP)
  betMinTarget: number; betMaxTarget: number; // Focus Bet session target range
};
export const DEFAULT_XP: XpRules = {
  focusTier1Min: 10, focusTier1Xp: 10,
  focusTier2Min: 25, focusTier2Xp: 15,
  focusTier3Min: 60, focusTier3Xp: 25,
  focusTier4Min: 90, focusTier4Xp: 35,
  focusTier5Min: 120, focusTier5Xp: 45,
  focusXpPerDay: 16,
  dailyBonus: 50, weeklyGoal: 150, streak7: 100,
  projectComplete: 100, projectMinTasks: 3, projectXpPerDay: 2,
  taskFocusEasy: 10, taskFocusMedium: 25, taskFocusDifficult: 45, taskFocusPercent: 80,
  freezePrice: 150, freezeMax: 2,
  betMinStake: 50, betMaxStake: 300, betMinTarget: 3, betMaxTarget: 20,
};

export type FocusTier = { min: number; xp: number };
/** The configured tiers, shortest first, without empty ones. */
export function focusTiers(rules: XpRules): FocusTier[] {
  return ([1, 2, 3, 4, 5] as const)
    .map((i) => ({ min: rules[`focusTier${i}Min`], xp: rules[`focusTier${i}Xp`] }))
    .filter((t) => t.min > 0 && t.xp > 0)
    .sort((a, b) => a.min - b.min);
}
/** XP for a finished session of this many minutes: the longest tier it reaches, 0 below the first. */
export function focusXpFor(rules: XpRules, minutes: number) {
  let xp = 0;
  for (const t of focusTiers(rules)) if (minutes >= t.min) xp = t.xp;
  return xp;
}

export type LevelDef = { level: number; name: string; xp: number };
export const DEFAULT_LEVELS: LevelDef[] = [
  { level: 1, name: "Beginner", xp: 0 },
  { level: 2, name: "Starter", xp: 100 },
  { level: 3, name: "Builder", xp: 300 },
  { level: 4, name: "Achiever", xp: 600 },
  { level: 5, name: "Performer", xp: 1000 },
  { level: 6, name: "Advanced", xp: 1600 },
  { level: 7, name: "Expert", xp: 2500 },
  { level: 8, name: "Master", xp: 3800 },
  { level: 9, name: "Elite", xp: 5500 },
  { level: 10, name: "Legend", xp: 8000 },
];

export type AppConfig = { plans: Record<Tier, Plan>; xp: XpRules; levels: LevelDef[] };

let cache: { at: number; value: AppConfig } | null = null;

/** Defaults merged with admin overrides from app_config. Cached for 30 seconds. */
export async function getConfig(): Promise<AppConfig> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const rows = await sql<{ key: string; value: unknown }[]>`select key, value from app_config where key in ('plans','xp','levels')`;
  const o = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<{ plans: Partial<Record<Tier, Partial<Plan>>>; xp: Partial<XpRules>; levels: LevelDef[] }>;
  const plans = Object.fromEntries(
    TIERS.map((t) => [t, { ...DEFAULT_PLANS[t], ...(o.plans?.[t] ?? {}), tier: t, features: DEFAULT_PLANS[t].features }]),
  ) as Record<Tier, Plan>;
  const levels = Array.isArray(o.levels) && o.levels.length ? [...o.levels].sort((a, b) => a.xp - b.xp) : DEFAULT_LEVELS;
  const value = { plans, xp: { ...DEFAULT_XP, ...(o.xp ?? {}) }, levels };
  cache = { at: Date.now(), value };
  return value;
}

export function clearConfigCache() {
  cache = null;
}

export function levelInfo(xpLifetime: number, levels: LevelDef[]) {
  let idx = 0;
  for (let i = 0; i < levels.length; i++) if (xpLifetime >= levels[i].xp) idx = i;
  const cur = levels[idx];
  const next = levels[idx + 1] ?? null;
  const progress = next ? (xpLifetime - cur.xp) / (next.xp - cur.xp) : 1;
  return { level: cur.level, name: cur.name, floor: cur.xp, next: next?.xp ?? null, nextName: next?.name ?? null, progress: Math.max(0, Math.min(1, progress)) };
}

/**
 * Focus minutes a task needs, and the seconds required for it to count. When the AI coach (or a teacher) gave the task
 * a time, that time is the target, so the timer and the task agree; otherwise the difficulty default. At least 5 minutes.
 */
export function taskFocusTarget(rules: XpRules, difficulty: string, aiTargetMin: number | null | undefined) {
  const byDifficulty = difficulty === "easy" ? rules.taskFocusEasy : difficulty === "difficult" ? rules.taskFocusDifficult : rules.taskFocusMedium;
  const targetMin = aiTargetMin ? Math.min(480, Math.max(5, Math.round(aiTargetMin))) : byDifficulty;
  const requiredSec = Math.ceil(targetMin * 60 * (Math.max(0, Math.min(100, rules.taskFocusPercent)) / 100));
  return { targetMin, requiredSec };
}
