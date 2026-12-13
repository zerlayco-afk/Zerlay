// Shared by the server page (route parsing) and the client Store view.
/** Store sections (one menu item, four tabs; Planets is its own page). */
export const STORE_CATS = { themes: ["accent", "background", "theme"], rewards: ["avatar", "frame", "title", "badge", "effect"], other: ["widget", "layout"] } as const;
export type StoreCat = keyof typeof STORE_CATS;
/** Filters inside a section. Old ?tab= links still land in the right place. */
export const FILTERS = ["all", "owned", "equipped", "plan", "history"] as const;
export type Filter = (typeof FILTERS)[number];
export function storeRoute(tab?: string, cat?: string): { cat: StoreCat; filter: Filter } {
  const legacy: Record<string, { cat?: StoreCat; filter?: Filter }> = { profile: { cat: "rewards" }, themes: { cat: "themes" }, productivity: { cat: "other" }, inventory: { filter: "owned" }, plan: { filter: "plan" }, history: { filter: "history" } };
  const l = tab ? legacy[tab] ?? (FILTERS.includes(tab as Filter) ? { filter: tab as Filter } : {}) : {};
  const c = (cat && cat in STORE_CATS ? cat : l.cat ?? "themes") as StoreCat;
  return { cat: c, filter: l.filter ?? "all" };
}
