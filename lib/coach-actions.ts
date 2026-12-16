import type { CoachAction } from "@/lib/server/ai";

/**
 * Keeps only actions the app can carry out: known types, the fields each one needs, and class ids that belong to this
 * teacher. Anything else is dropped rather than shown as a button that would fail.
 */
export function cleanActions(actions: CoachAction[], classIds: string[]): CoachAction[] {
  const own = new Set(classIds);
  const date = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "");
  return actions.flatMap((a): CoachAction[] => {
    const base = { ...a, topic: a.topic.trim().slice(0, 200), title: a.title.trim().slice(0, 120), instructions: a.instructions.trim().slice(0, 1000), body: a.body.trim().slice(0, 2000), due_date: date(a.due_date) };
    if (a.class_id && !own.has(a.class_id)) return [];
    switch (a.type) {
      case "set_theme": return a.theme ? [{ ...base, class_id: "" }] : [];
      case "create_test": return base.topic.length >= 2 ? [{ ...base, count: Math.min(20, Math.max(3, a.count || 10)), difficulty: a.difficulty || "medium" }] : [];
      case "class_assignment": return a.class_id && base.title && a.kind ? [{ ...base, estimate_min: a.estimate_min >= 5 ? Math.min(480, a.estimate_min) : 0 }] : [];
      case "class_announcement": return a.class_id && base.body ? [base] : [];
      default: return [];
    }
  }).slice(0, 4);
}
