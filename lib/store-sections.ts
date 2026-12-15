// Shared by the server page (route parsing) and the client Store view.
/** Store sections (one menu item; Planets is its own page and opens first). Accents and backgrounds live in Other. */
export const STORE_CATS = { rewards: ["avatar", "frame", "title", "badge", "effect"], other: ["accent", "background", "theme", "widget", "layout"] } as const;
export type StoreCat = keyof typeof STORE_CATS;
/** Filters inside a section. Old ?tab= links still land in the right place. */
export const FILTERS = ["all", "owned", "equipped", "plan", "history"] as const;
export type Filter = (typeof FILTERS)[number];
/** null = no section asked for: the Store opens on the Planets page. Old ?tab= and ?cat=themes links still work. */
export function storeRoute(tab?: string, cat?: string): { cat: StoreCat; filter: Filter } | null {
  if (!tab && !cat) return null;
  const legacy: Record<string, { cat?: StoreCat; filter?: Filter }> = { profile: { cat: "rewards" }, themes: { cat: "other" }, productivity: { cat: "other" }, inventory: { filter: "owned" }, plan: { filter: "plan" }, history: { filter: "history" } };
  const l = tab ? legacy[tab] ?? (FILTERS.includes(tab as Filter) ? { filter: tab as Filter } : {}) : {};
  const c = (cat === "themes" ? "other" : cat && cat in STORE_CATS ? cat : l.cat ?? "rewards") as StoreCat;
  return { cat: c, filter: l.filter ?? "all" };
}
