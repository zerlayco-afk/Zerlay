/** Colour palettes a user can pick in Settings. Sage + Cream is the default. CSS lives in app/globals.css (.zapp[data-palette]). */
export const PALETTES = [
  { id: "sage", swatch: ["#2c4565", "#9fb2d3", "#eef1f7"] },
  { id: "cloud", swatch: ["#34495a", "#829eaf", "#dce8ee"] },
  { id: "lavender", swatch: ["#2f2b3d", "#b9afcf", "#e4e0f1"] },
  { id: "momentum", swatch: ["#111827", "#7657f6", "#a7f3d0"] },
  { id: "midnight", swatch: ["#05060b", "#7c3aed", "#22d3ee"] },
  { id: "ocean", swatch: ["#0c1e2e", "#2563eb", "#93c5fd"] },
  { id: "forest", swatch: ["#0f1f17", "#047857", "#6ee7b7"] },
  { id: "sunset", swatch: ["#22140f", "#c2410c", "#fdba74"] },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
export const DEFAULT_PALETTE: PaletteId = "sage";
export const PALETTE_IDS = PALETTES.map((p) => p.id) as [PaletteId, ...PaletteId[]];
export const isPalette = (v: unknown): v is PaletteId => typeof v === "string" && (PALETTE_IDS as string[]).includes(v);
