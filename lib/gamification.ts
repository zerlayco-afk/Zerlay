/** Shared catalog constants (safe for client and server). */
export const ACHIEVEMENT_ICONS = [
  "Footprints", "Rocket", "Sun", "Flame", "Timer", "Swords", "Zap", "Crown", "Medal", "Gem", "CalendarCheck", "Leaf", "Moon",
  "Sparkles", "Shield", "Trophy", "Star", "Award", "FolderCheck", "Flag", "Hourglass", "Brain",
] as const;

/** Criteria types the achievement engine knows how to measure (see achievementProgress in lib/server/engine.ts). */
export const ACHIEVEMENT_TYPES = [
  "tasks_completed", "streak", "focus_sessions", "focus_hours", "weekly_goal", "perfect_day", "on_time_tasks", "level", "projects_completed",
] as const;

export const CHALLENGE_METRICS = [
  "tasks_completed", "active_days", "goal_days", "focus_minutes", "focus_sessions", "weekend_tasks", "category_days", "projects_completed",
] as const;
