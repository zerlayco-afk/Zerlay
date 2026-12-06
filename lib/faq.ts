/** FAQ entries on the landing page. Text lives in messages/<locale>.json under land.faq.<key>. */
export const FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"] as const;
/** Entries marked "In development". */
export const FAQ_IN_DEVELOPMENT = new Set<string>(["q5"]);
