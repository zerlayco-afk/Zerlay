/**
 * Procedural surface maps for the Planet Store (equirectangular, 2:1). Noise is sampled on the unit
 * sphere, so there is no seam at the date line and no pinching at the poles. Deterministic per body.
 */
import type { PlanetBody } from "@/lib/game/planets";

type RGB = [number, number, number];

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0: number, e1: number, v: number) => { const t = clamp01((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/** Colour from a palette ramp, t in [0, 1]. */
function ramp(p: RGB[], t: number): RGB {
  const x = clamp01(t) * (p.length - 1);
  const i = Math.min(p.length - 2, Math.floor(x));
  return mix(p[i], p[i + 1], x - i);
}

/** Small, fast 3D value noise with a seed. */
function makeNoise(seed: number) {
  const perm = new Uint8Array(512);
  let s = seed * 2654435761 >>> 0;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = new Float32Array(256).map(() => rnd());
  const h = (x: number, y: number, z: number) => val[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
  const f = (t: number) => t * t * (3 - 2 * t);
  function noise(x: number, y: number, z: number) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = f(xf), v = f(yf), w = f(zf);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
      w,
    );
  }
  function fbm(x: number, y: number, z: number, oct = 5) {
    let a = 0.5, fr = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) { sum += a * noise(x * fr, y * fr, z * fr); norm += a; a *= 0.5; fr *= 2.03; }
    return sum / norm;
  }
  return { noise, fbm, rnd };
}

export type Surface = { width: number; height: number; data: Uint8ClampedArray; clouds?: Uint8ClampedArray };

const cache = new Map<string, Surface>();

/** RGBA surface map; `clouds` (alpha only, Earth) is a second layer. Cached per body and size. */
export function planetSurface(body: PlanetBody, width = 256): Surface {
  const key = `${body.id}:${width}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const height = width / 2;
  const { fbm, noise, rnd } = makeNoise(body.look.seed);
  const pal = body.look.palette.map(hex);
  const data = new Uint8ClampedArray(width * height * 4);
  const clouds = body.look.style === "earth" ? new Uint8ClampedArray(width * height) : undefined;

  // Craters: random spots on the sphere (rocky bodies).
  const craters: { x: number; y: number; z: number; r: number }[] = [];
  if (body.look.style === "rocky" || body.look.style === "pluto") {
    const n = body.look.style === "rocky" ? 70 : 25;
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      craters.push({ x: q * Math.cos(th), y: u, z: q * Math.sin(th), r: 0.03 + Math.pow(rnd(), 3) * 0.16 });
    }
  }
  const spot = body.look.spot;
  const sp = spot ? sph(spot.lat, spot.lon) : null;

  for (let j = 0; j < height; j++) {
    const lat = 90 - ((j + 0.5) / height) * 180;
    const la = (lat * Math.PI) / 180;
    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width) * 360 - 180;
      const lo = (lon * Math.PI) / 180;
      const x = Math.cos(la) * Math.cos(lo), y = Math.sin(la), z = Math.cos(la) * Math.sin(lo);
      let c: RGB;
      switch (body.look.style) {
        case "banded": {
          const warp = fbm(x * 3, y * 3, z * 3, 4) - 0.5;
          const b = Math.sin((y + warp * 0.12) * 22 + noise(x * 2, y * 9, z * 2) * 2);
          const b2 = Math.sin((y + warp * 0.08) * 47);
          c = ramp(pal, clamp01(0.5 + b * 0.32 + b2 * 0.1 + (fbm(x * 8, y * 30, z * 8, 3) - 0.5) * 0.35));
          if (Math.abs(y) > 0.82) c = mix(c, pal[0], smooth(0.82, 1, Math.abs(y)) * 0.45);
          break;
        }
        case "ice": {
          const b = Math.sin((y + (fbm(x * 2, y * 2, z * 2, 3) - 0.5) * 0.1) * 14);
          c = ramp(pal, clamp01(0.55 + b * 0.12 + (fbm(x * 5, y * 18, z * 5, 3) - 0.5) * 0.3));
          break;
        }
        case "cloudy": {
          const w = fbm(x * 2.2 + y * 1.5, y * 6, z * 2.2, 5);
          c = ramp(pal, clamp01(0.25 + w * 0.9));
          break;
        }
        case "earth": {
          const h = fbm(x * 1.8 + 7, y * 1.8, z * 1.8, 6);
          const ice = smooth(0.78, 0.86, Math.abs(y) + (noise(x * 6, y * 6, z * 6) - 0.5) * 0.1);
          if (h > 0.53) {
            const dry = smooth(0.1, 0.45, 1 - Math.abs(y) * 1.6) * fbm(x * 4, y * 4, z * 4, 3);
            c = mix(pal[2], pal[3], clamp01(dry * 1.6 + (h - 0.53) * 2));
          } else {
            c = mix(pal[0], pal[1], smooth(0.35, 0.53, h));
          }
          c = mix(c, pal[4], ice);
          const cl = fbm(x * 3 + 13, y * 4.5, z * 3, 5);
          clouds![j * width + i] = Math.round(255 * smooth(0.5, 0.72, cl));
          break;
        }
        case "mars": {
          const h = fbm(x * 2.5, y * 2.5, z * 2.5, 6);
          const dark = smooth(0.52, 0.6, fbm(x * 1.6 + 3, y * 1.6, z * 1.6, 4));
          c = mix(ramp(pal, 0.35 + h * 0.65), pal[0], dark * 0.55);
          c = mix(c, [246, 240, 236], smooth(0.86, 0.92, Math.abs(y) + (noise(x * 8, y * 8, z * 8) - 0.5) * 0.06));
          break;
        }
        case "pluto": {
          const h = fbm(x * 3, y * 3, z * 3, 5);
          c = ramp(pal, 0.15 + h * 0.6);
          // Tombaugh Regio: a bright heart near the equator facing lon 0.
          const hx = lo * 2.1, hy = la * 2.3 + 0.12;
          const heart = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy;
          const edge = smooth(0.04, -0.06, heart + (fbm(x * 9, y * 9, z * 9, 3) - 0.5) * 0.12);
          if (Math.abs(lo) < 1.2) c = mix(c, pal[3], 0.85 * edge);
          break;
        }
        default: {
          const h = fbm(x * 4, y * 4, z * 4, 6);
          c = ramp(pal.slice(0, 3), 0.2 + h * 0.8);
        }
      }
      // Craters
      for (const k of craters) {
        const dx = x - k.x, dy = y - k.y, dz = z - k.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / k.r;
        if (d < 1.15) {
          if (d < 0.85) c = mix(c, pal[0], 0.28 * (1 - d / 0.85));
          else c = mix(c, pal[Math.min(3, pal.length - 1)], 0.12 * (1 - Math.abs(d - 1) / 0.15));
        }
      }
      // Storm spot (Jupiter's Great Red Spot, Neptune's Great Dark Spot)
      if (spot && sp) {
        const dx = (x - sp[0]) * 0.75, dy = (y - sp[1]) * 1.6, dz = (z - sp[2]) * 0.75;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / spot.size;
        if (d < 1) c = mix(c, hex(spot.color), 0.85 * smooth(1, 0.55, d));
      }
      const o = (j * width + i) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
  }
  // Ceres: the bright salt spots of Occator crater.
  if (body.id === "sol-ceres") brightSpots(data, width, height, [[20, 120, 4], [21, 122, 2]]);
  const surf = { width, height, data, clouds };
  cache.set(key, surf);
  return surf;
}

function sph(lat: number, lon: number): [number, number, number] {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)];
}

function brightSpots(data: Uint8ClampedArray, w: number, h: number, spots: [number, number, number][]) {
  for (const [lat, lon, r] of spots) {
    const cx = ((lon + 180) / 360) * w, cy = ((90 - lat) / 180) * h, rr = (r / 360) * w;
    for (let j = Math.floor(cy - rr); j <= cy + rr; j++) for (let i = Math.floor(cx - rr); i <= cx + rr; i++) {
      const d = Math.hypot(i - cx, j - cy) / rr;
      if (d > 1 || j < 0 || j >= h) continue;
      const o = (j * w + ((i % w) + w) % w) * 4, t = 1 - d;
      for (let k = 0; k < 3; k++) data[o + k] = data[o + k] + (250 - data[o + k]) * t;
    }
  }
}

/** Radial ring profile (0 = inner edge, 1 = outer), RGBA strip 256 × 1. */
export function ringProfile(body: PlanetBody): Uint8ClampedArray {
  const ring = body.look.ring!;
  const { noise } = makeNoise(body.look.seed + 5);
  const c = hex(ring.color);
  const out = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = 0.25 + 0.6 * noise(t * 40, 0.5, 0.5) * (0.6 + 0.4 * Math.sin(t * 9));
    if (body.id === "sol-saturn") {
      // C ring (faint) → B ring (bright) → Cassini division → A ring.
      a = t < 0.22 ? 0.18 + t : t < 0.55 ? 0.75 + 0.2 * noise(t * 60, 1, 1) : a;
      if (ring.gap && Math.abs(t - ring.gap) < 0.035) a = 0.04;
    }
    if (body.id === "sol-uranus" || body.id === "sol-haumea") a = 0.2 + 0.5 * Math.pow(noise(t * 18, 2, 2), 3);
    const edge = smooth(0, 0.04, t) * smooth(1, 0.94, t);
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = Math.round(255 * clamp01(a) * edge);
  }
  return out;
}
