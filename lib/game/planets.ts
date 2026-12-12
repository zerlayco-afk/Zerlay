/**
 * Planet Store catalog: the real Solar System (8 planets + 5 IAU dwarf planets). Numbers follow NASA's
 * planetary fact sheets; moon counts are officially recognised moons as of 2025. Texts (overview,
 * position, atmosphere, facts) live in messages/*.json under planets.bodies.<id>. The bodies are also
 * galaxy items (see galaxy-items.ts, `solar: true`), so buying, inventory, placement and achievements
 * reuse the galaxy shop code. Each body is unique: one copy per user.
 */
import type { Rarity } from "./galaxy-items";

export type BodyType = "planet" | "dwarf";
export type SurfaceStyle = "rocky" | "cloudy" | "earth" | "mars" | "banded" | "ice" | "pluto";

export type PlanetLook = {
  style: SurfaceStyle;
  /** Base colours for the procedural texture, dark → light. */
  palette: string[];
  /** Ring: inner / outer radius in planet radii, colour. */
  ring?: { inner: number; outer: number; color: string; gap?: number };
  /** Axial tilt in degrees (shown in 3D). */
  tilt: number;
  /** Shape stretch along x (Haumea is elongated). */
  stretch?: number;
  /** Seed for the texture noise. */
  seed: number;
  /** Large storm spot (Jupiter, Neptune). */
  spot?: { lat: number; lon: number; size: number; color: string };
  /** Longitude (degrees) to turn towards the viewer first: the body's most recognisable side. */
  face?: number;
  /** Glow around the globe (atmosphere). */
  halo?: string;
};

export type PlanetFacts = {
  diameterKm: number;
  /** Mass relative to Earth. */
  massEarth: number;
  /** Mean distance from the Sun in astronomical units. */
  distanceAu: number;
  /** Length of one rotation in hours (sidereal). Negative = retrograde. */
  rotationHours: number;
  /** Orbital period in Earth days. */
  yearDays: number;
  /** Mean temperature in °C. */
  tempC: number;
  moons: number;
  /** Surface gravity (cloud tops for giants), m/s². */
  gravity: number;
};

export type PlanetBody = {
  id: string;
  /** Order by mean distance from the Sun among the 13 bodies (1 = closest). */
  order: number;
  type: BodyType;
  rarity: Rarity;
  price: number;
  facts: PlanetFacts;
  look: PlanetLook;
};

export const PLANET_PRICE: Record<Rarity, number> = { common: 300, uncommon: 600, rare: 1200, epic: 2500, legendary: 5000 };

const B = (id: string, order: number, type: BodyType, rarity: Rarity, facts: PlanetFacts, look: PlanetLook): PlanetBody =>
  ({ id, order, type, rarity, price: PLANET_PRICE[rarity], facts, look });

export const PLANETS: readonly PlanetBody[] = [
  B("sol-mercury", 1, "planet", "common",
    { diameterKm: 4879, massEarth: 0.055, distanceAu: 0.39, rotationHours: 1407.6, yearDays: 88, tempC: 167, moons: 0, gravity: 3.7 },
    { style: "rocky", palette: ["#4a4540", "#7a736b", "#a39a90", "#c9c0b5"], tilt: 0, seed: 11 }),
  B("sol-venus", 2, "planet", "uncommon",
    { diameterKm: 12104, massEarth: 0.815, distanceAu: 0.72, rotationHours: -5832.5, yearDays: 224.7, tempC: 464, moons: 0, gravity: 8.87 },
    { style: "cloudy", palette: ["#a8783a", "#d4a55e", "#e8c98c", "#f4e2b8"], tilt: 177, seed: 23, halo: "#f4d9a0" }),
  B("sol-earth", 3, "planet", "legendary",
    { diameterKm: 12756, massEarth: 1, distanceAu: 1, rotationHours: 23.9, yearDays: 365.25, tempC: 15, moons: 1, gravity: 9.81 },
    { style: "earth", palette: ["#0d2f5c", "#1f5f9a", "#3f8a4a", "#a8935a", "#f2f5f7"], tilt: 23.4, seed: 37, halo: "#7fb6ff" }),
  B("sol-mars", 4, "planet", "uncommon",
    { diameterKm: 6792, massEarth: 0.107, distanceAu: 1.52, rotationHours: 24.6, yearDays: 687, tempC: -65, moons: 2, gravity: 3.71 },
    { style: "mars", palette: ["#5a2414", "#9a4426", "#c46a3c", "#e0a070"], tilt: 25.2, seed: 41, halo: "#f0a37a" }),
  B("sol-ceres", 5, "dwarf", "common",
    { diameterKm: 939, massEarth: 0.00016, distanceAu: 2.77, rotationHours: 9.1, yearDays: 1682, tempC: -105, moons: 0, gravity: 0.28 },
    { style: "rocky", palette: ["#3a3836", "#5b5855", "#7a7672", "#e8e4dc"], tilt: 4, seed: 53, face: 120 }),
  B("sol-jupiter", 6, "planet", "epic",
    { diameterKm: 142984, massEarth: 317.8, distanceAu: 5.2, rotationHours: 9.9, yearDays: 4333, tempC: -110, moons: 95, gravity: 24.79 },
    { style: "banded", palette: ["#7a4f32", "#b07d55", "#d8b48a", "#efe0c4", "#c69a6a"], tilt: 3.1, seed: 67, face: 40,
      spot: { lat: -22, lon: 40, size: 0.2, color: "#b4452a" } }),
  B("sol-saturn", 7, "planet", "legendary",
    { diameterKm: 120536, massEarth: 95.2, distanceAu: 9.54, rotationHours: 10.7, yearDays: 10759, tempC: -140, moons: 274, gravity: 10.44 },
    { style: "banded", palette: ["#9a7d4e", "#c8aa72", "#e3cc98", "#f1e2bc", "#d6bb85"], tilt: 26.7, seed: 71,
      ring: { inner: 1.24, outer: 2.27, color: "#dcc79a", gap: 0.62 } }),
  B("sol-uranus", 8, "planet", "rare",
    { diameterKm: 51118, massEarth: 14.5, distanceAu: 19.2, rotationHours: -17.2, yearDays: 30687, tempC: -195, moons: 28, gravity: 8.69 },
    { style: "ice", palette: ["#6fb8c4", "#8fd0d8", "#a9e0e4", "#c8eef0"], tilt: 97.8, seed: 83,
      ring: { inner: 1.6, outer: 2.0, color: "#9fb4bc" }, halo: "#a9e0e4" }),
  B("sol-neptune", 9, "planet", "rare",
    { diameterKm: 49528, massEarth: 17.1, distanceAu: 30.1, rotationHours: 16.1, yearDays: 60190, tempC: -200, moons: 16, gravity: 11.15 },
    { style: "ice", palette: ["#1a3a8a", "#2f5bc4", "#4f7fe0", "#8fb0f0"], tilt: 28.3, seed: 97, face: -30,
      spot: { lat: -20, lon: -30, size: 0.12, color: "#142a66" }, halo: "#5f8af0" }),
  B("sol-pluto", 10, "dwarf", "epic",
    { diameterKm: 2377, massEarth: 0.0022, distanceAu: 39.5, rotationHours: -153.3, yearDays: 90560, tempC: -225, moons: 5, gravity: 0.62 },
    { style: "pluto", palette: ["#5a3f2e", "#9a7558", "#c9a888", "#efe4d6"], tilt: 0, seed: 101, face: 0 } /* drawn north-up, like the New Horizons photos (real obliquity 122°) */),
  B("sol-haumea", 11, "dwarf", "rare",
    { diameterKm: 1600, massEarth: 0.00067, distanceAu: 43.1, rotationHours: 3.9, yearDays: 103731, tempC: -241, moons: 2, gravity: 0.4 },
    { style: "ice", palette: ["#b8b4ae", "#d4d0ca", "#e8e5e0", "#f8f7f4"], tilt: 0, stretch: 1.55, seed: 113,
      ring: { inner: 1.6, outer: 1.75, color: "#8a8680" } }),
  B("sol-makemake", 12, "dwarf", "uncommon",
    { diameterKm: 1430, massEarth: 0.00052, distanceAu: 45.4, rotationHours: 22.8, yearDays: 111766, tempC: -239, moons: 1, gravity: 0.5 },
    { style: "rocky", palette: ["#6a3a24", "#a45e3a", "#c98a5e", "#e8c0a0"], tilt: 0, seed: 127 }),
  B("sol-eris", 13, "dwarf", "epic",
    { diameterKm: 2326, massEarth: 0.0028, distanceAu: 67.7, rotationHours: 378.9, yearDays: 204178, tempC: -231, moons: 1, gravity: 0.82 },
    { style: "ice", palette: ["#c4c2c0", "#dedcda", "#efeeec", "#fbfbfa"], tilt: 0, seed: 131 }),
];

export const PLANET_IDS = PLANETS.map((p) => p.id);

export function findPlanet(id: string): PlanetBody | undefined {
  return PLANETS.find((p) => p.id === id);
}

/**
 * Study bonus of an owned body, in percent: the closer to the Sun, the more it adds to every study
 * session (Mercury +7 %, then 0.5 % less per step outwards, Eris +1 %). All 13 together: +52 %.
 * Like the galaxy bonus it is spendable only (it never raises levels or leaderboards).
 */
export function planetBonusPct(body: Pick<PlanetBody, "order">): number {
  return 7.5 - body.order * 0.5;
}

/** Total planet bonus as a fraction (0.52 = +52 %) for the planet ids a user owns. Unknown ids and repeats are ignored. */
export function planetBonus(ownedIds: readonly string[]): number {
  let pct = 0;
  for (const id of new Set(ownedIds)) { const b = findPlanet(id); if (b) pct += planetBonusPct(b); }
  return Math.round(pct * 10) / 1000;
}
