/** Notification categories and their defaults (shared by server and settings UI). */
export const NOTIFICATION_TYPES = [
  { id: "deadline", label: "Upcoming deadlines", description: "Tasks due today or tomorrow.", default: true },
  { id: "task_reminder", label: "Task reminders", description: "Overdue tasks that need attention.", default: true },
  { id: "task_completed", label: "Completed tasks", description: "A note each time you finish a task.", default: false },
  { id: "xp", label: "XP earned", description: "Bonus XP such as daily and weekly rewards.", default: true },
  { id: "level_up", label: "Level-ups", description: "When you reach a new level.", default: true },
  { id: "achievement", label: "Achievements", description: "When you unlock an achievement.", default: true },
  { id: "challenge", label: "Challenges", description: "Challenge progress and completion.", default: true },
  { id: "friend", label: "Friends", description: "Friend requests and competition invites.", default: true },
  { id: "class", label: "Classes", description: "Join requests and new assignments from your teachers.", default: true },
  { id: "family", label: "Parent links", description: "Parent link requests, approvals and changes.", default: true },
  { id: "subscription", label: "Subscription", description: "Billing and plan changes.", default: true },
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number]["id"];

export function notificationEnabled(prefs: Record<string, boolean> | null | undefined, type: NotificationType) {
  const def = NOTIFICATION_TYPES.find((t) => t.id === type)?.default ?? true;
  return prefs && typeof prefs[type] === "boolean" ? prefs[type] : def;
}
