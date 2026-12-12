/**
 * Software 3D renderer for planet cards: projects the procedural surface onto a lit sphere (with axial
 * tilt, rings and a soft atmosphere) into a 2D canvas. No WebGL, so a grid of 13 planets works on any
 * phone, and spinning one card costs about a millisecond per frame.
 */
import type { PlanetBody } from "@/lib/game/planets";
import { planetSurface, ringProfile } from "./planet-texture";

const INCL = (18 * Math.PI) / 180; // we look slightly down on the equator
const L = norm([-0.55, 0.38, 0.74]);

function norm(v: number[]): [number, number, number] { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }

const ringCache = new Map<string, Uint8ClampedArray>();

/** How far the art reaches from the centre, in planet radii (rings, elongation, halo). */
export function extentOf(body: PlanetBody): number {
  return Math.max(body.look.ring ? body.look.ring.outer : 1, body.look.stretch ?? 1) * (body.look.halo ? 1.1 : 1.04);
}

/** Spin (radians) that turns the body's signature feature (look.face, degrees of longitude) to the viewer. */
export function faceSpin(body: PlanetBody): number {
  return (((body.look.face ?? -60) + 90) * Math.PI) / 180;
}

/**
 * Draws `body` turned by `spin` radians into ctx (square, px × px device pixels).
 * `texWidth` picks the surface resolution (256 for cards, 512 for big views).
 */
export function drawPlanet(ctx: CanvasRenderingContext2D, body: PlanetBody, px: number, spin: number, texWidth = 256) {
  const surf = planetSurface(body, texWidth);
  const ring = body.look.ring;
  let prof: Uint8ClampedArray | undefined;
  if (ring) { prof = ringCache.get(body.id); if (!prof) { prof = ringProfile(body); ringCache.set(body.id, prof); } }
  const img = ctx.createImageData(px, px);
  const out = img.data;
  const R = px / 2 / extentOf(body);
  const cx = px / 2, cy = px / 2;
  const tilt = (body.look.tilt * Math.PI) / 180;
  const ct = Math.cos(tilt), st = Math.sin(tilt), ci = Math.cos(INCL), si = Math.sin(INCL);
  const stretch = body.look.stretch ?? 1;
  // Ring plane normal in view space: Rz(tilt) · Rx(incl) · (0, 1, 0)
  const n1y = ci, n1z = si; // after Rx
  const nx = -st * n1y, ny = ct * n1y, nz = n1z;
  const halo = body.look.halo ? [parseInt(body.look.halo.slice(1, 3), 16), parseInt(body.look.halo.slice(3, 5), 16), parseInt(body.look.halo.slice(5, 7), 16)] : null;
  const W = surf.width, H = surf.height, tex = surf.data, clouds = surf.clouds;

  // view → planet frame (inverse of Rz(tilt)·Rx(incl))
  const toPlanet = (vx: number, vy: number, vz: number): [number, number, number] => {
    const ax = ct * vx + st * vy, ay = -st * vx + ct * vy, az = vz; // Rz(-tilt)
    return [ax, ci * ay + si * az, -si * ay + ci * az]; // Rx(-incl)
  };

  for (let j = 0; j < px; j++) {
    const sy = (cy - j - 0.5) / R;
    for (let i = 0; i < px; i++) {
      const sx = (cx - i - 0.5) / -R;
      const o = (j * px + i) * 4;
      // Sphere (ellipsoid along the planet's x for Haumea: approximated on screen)
      const ex = sx / stretch;
      const d2 = ex * ex + sy * sy;
      let sphereZ = -Infinity;
      let r = 0, g = 0, b = 0, a = 0;
      if (d2 <= 1) {
        const zz = Math.sqrt(1 - d2);
        sphereZ = zz;
        const p = toPlanet(ex, sy, zz);
        const lat = Math.asin(Math.max(-1, Math.min(1, p[1])));
        let lon = Math.atan2(p[2], p[0]) + spin;
        lon = ((lon % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const u = Math.min(W - 1, Math.floor((lon / (2 * Math.PI)) * W));
        const v = Math.min(H - 1, Math.floor((0.5 - lat / Math.PI) * H));
        const t = (v * W + u) * 4;
        r = tex[t]; g = tex[t + 1]; b = tex[t + 2];
        if (clouds) { const c = (clouds[v * W + u] / 255) * 0.85; r += (250 - r) * c; g += (252 - g) * c; b += (255 - b) * c; }
        const lam = Math.max(0, ex * L[0] + sy * L[1] + zz * L[2]);
        const shade = 0.06 + 0.98 * Math.pow(lam, 0.85);
        const limb = halo ? 0.9 + 0.1 * zz : 0.75 + 0.25 * zz;
        r *= shade * limb; g *= shade * limb; b *= shade * limb;
        if (halo) {
          // Atmosphere: light scattered at the rim on the day side.
          const rim = Math.pow(1 - zz, 2.2) * (0.25 + 0.75 * Math.max(0, ex * L[0] + sy * L[1] + 0.3)) * 0.9;
          r += (halo[0] - r) * rim; g += (halo[1] - g) * rim; b += (halo[2] - b) * rim;
        }
        a = 255;
        // Edge anti-aliasing
        const edge = (1 - Math.sqrt(d2)) * R;
        if (edge < 1) a = Math.max(0, edge) * 255;
      }
      if (prof && ring) {
        // Orthographic ray along z through (sx, sy) hits the ring plane where n · X = 0.
        if (Math.abs(nz) > 1e-4) {
          const rz = -(nx * sx + ny * sy) / nz;
          const p = toPlanet(sx, sy, rz);
          const rad = Math.hypot(p[0], p[2]);
          if (rad >= ring.inner && rad <= ring.outer && (rz > sphereZ || d2 > 1)) {
            const k = Math.min(255, Math.floor(((rad - ring.inner) / (ring.outer - ring.inner)) * 255)) * 4;
            const ra = prof[k + 3] / 255;
            // Planet's shadow on the ring (behind the planet, away from the light).
            const dl = sx * L[0] + sy * L[1] + rz * L[2];
            const qx = sx - dl * L[0], qy = sy - dl * L[1], qz = rz - dl * L[2];
            const lit = dl < 0 && qx * qx + qy * qy + qz * qz < 1 ? 0.3 : 1;
            const rr = prof[k] * (0.55 + 0.45 * lit), rg = prof[k + 1] * (0.55 + 0.45 * lit), rb = prof[k + 2] * (0.55 + 0.45 * lit);
            const ba = a / 255;
            const oa = ra + ba * (1 - ra);
            if (oa > 0) {
              r = (rr * ra + r * ba * (1 - ra)) / oa; g = (rg * ra + g * ba * (1 - ra)) / oa; b = (rb * ra + b * ba * (1 - ra)) / oa;
            }
            a = oa * 255;
          }
        }
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
    }
  }
  ctx.clearRect(0, 0, px, px);
  if (body.look.halo) {
    const grd = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.1);
    grd.addColorStop(0, `${body.look.halo}55`);
    grd.addColorStop(1, `${body.look.halo}00`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, px, px);
    const tmp = document.createElement("canvas");
    tmp.width = px; tmp.height = px;
    tmp.getContext("2d")!.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0);
  } else {
    ctx.putImageData(img, 0, 0);
  }
}
