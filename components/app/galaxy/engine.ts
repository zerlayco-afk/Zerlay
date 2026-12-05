/**
 * Living Galaxy 3D engine: plain three.js, created imperatively and driven by GalaxyScene.tsx.
 * Everything is procedural (shaders, canvas textures, primitive geometry): no downloaded models or
 * textures, so there is nothing to license and only a few kilobytes of code to load.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GALAXY_CATALOG, type GalaxyLevel, type GalaxyObject } from "@/lib/game/galaxy";

export type Quality = "low" | "medium" | "high";

const Q = {
  low: { ico: 3, pr: 1, stars: 1200, seg: 32, belt: 260, ships: 2, nebula: 2, dust: 200, aa: false },
  medium: { ico: 4, pr: 1.5, stars: 2600, seg: 48, belt: 600, ships: 4, nebula: 4, dust: 400, aa: true },
  high: { ico: 4, pr: 2, stars: 5200, seg: 72, belt: 1200, ships: 7, nebula: 6, dust: 700, aa: true },
} as const;

export type EngineOptions = {
  quality: Quality;
  reducedMotion: boolean;
  levels: Record<string, GalaxyLevel>;
  warmth: number;
  dust: number;
  onSelect: (id: string | null) => void;
  onReady: (info: { renderer: string }) => void;
  onFps?: (fps: number, pixelRatio: number) => void;
  /** Element the engine positions over the labelled object (hovered, else focused). */
  label?: HTMLElement | null;
  onHover?: (id: string | null) => void;
};

export type GalaxyEngine = {
  setLevels(levels: Record<string, GalaxyLevel>): void;
  setAtmosphere(warmth: number, dust: number): void;
  focus(id: string | null): void;
  celebrate(id: string): void;
  dispose(): void;
};

/* --------------------------------------------------------------------------------- shaders */

const NOISE = /* glsl */ `
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

const SURFACE_VERT = /* glsl */ `
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec3 vView;
void main(){
  vObj = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Low-poly planets: the relief is real geometry (displaced icosphere, see planetGeometry); the shader
// lights each facet flat and colours it in poster-like bands by height (vH).
// uType: 0 rocky, 1 banded cloud giant, 2 ocean / meadow, 3 volcanic
const PLANET_VERT = /* glsl */ `
attribute float aH;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec3 vView; varying float vH;
void main(){
  vObj = position; vH = aH;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PLANET_FRAG = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uLight;
uniform float uLife; uniform float uDust; uniform float uSeed; uniform float uType; uniform float uCity; uniform float uTime;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec3 vView; varying float vH;
${NOISE}
void main(){
  // Flat (faceted) normal from screen-space derivatives, oriented outwards
  vec3 fn = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(fn, vN) < 0.0) fn = -fn;
  vec3 n = normalize(vObj);
  float h = vH;
  vec3 col; float glow = 0.0;
  // Tiny per-facet tint jitter gives the hand-made, crumpled-paper look of low-poly art
  float jit = (fract(sin(dot(floor(vObj * 40.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453) - 0.5) * 0.07;
  if (uType < 0.5) {
    col = h < 0.15 ? uA * 0.6 : h < 0.25 ? uA * 0.8 : h < 0.55 ? uA : h < 0.8 ? mix(uA, uB, 0.55) : uC;
  } else if (uType < 1.5) {
    float b = mod(floor((n.y * 0.5 + 0.5) * 9.0 + h * 2.2), 4.0);
    col = b < 1.0 ? uA : b < 2.0 ? uB : b < 3.0 ? uC : mix(uA, uB, 0.5);
  } else if (uType < 2.5) {
    col = h < 0.5 ? uA * (0.85 + h * 0.3) : h < 0.72 ? uB : h < 0.9 ? mix(uB, uC, 0.5) : uC;
    if (abs(n.y) > 0.88) col = vec3(0.95, 0.97, 1.0);
  } else {
    col = h < 0.3 ? uB : h < 0.6 ? uA * 0.62 : uA * 0.85;
    glow = h < 0.3 ? 1.0 : 0.0;
  }
  col *= 1.0 + jit;
  float grey = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(grey), col, 1.22); // a little extra saturation, like painted toys
  vec3 dormant = vec3(grey * 0.42 + 0.06);
  col = mix(dormant, col, uLife);
  vec3 L = normalize(-vWorld);
  float nd = dot(fn, L);
  float lit = max(nd, 0.0);
  // Soft wrapped key light from Solmira plus a cool fill from the viewer, so the night side keeps
  // its facets readable instead of going black.
  float wrap = max((nd + 0.35) / 1.35, 0.0);
  float fill = 0.16 + 0.22 * max(dot(fn, vView), 0.0);
  vec3 c = col * (uLight * (0.06 + 0.95 * wrap) + vec3(0.78, 0.84, 1.0) * fill * (0.45 + 0.55 * uLife));
  // Lights on the night side once the world is alive again
  float night = 1.0 - smoothstep(-0.05, 0.2, dot(normalize(vN), L));
  float city = step(0.76, vnoise(n * 18.0 + uSeed)) * step(0.5, h) * night * uCity * uLife;
  c += vec3(1.0, 0.72, 0.38) * city * 0.9;
  c += uB * glow * uLife * 0.85 * (0.55 + 0.45 * night);
  // Dust from inactivity: muted, never destroyed
  c = mix(c, vec3(0.42, 0.39, 0.36) * (0.08 + lit * 0.35), uDust * 0.55);
  float rim = pow(1.0 - max(dot(normalize(vN), vView), 0.0), 3.0);
  c += uC * rim * 0.3 * uLife * (0.3 + lit);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ------------------------------------------------------------------ low-poly planet geometry */

function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
function hash3(x: number, y: number, z: number) {
  let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise3(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
           l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v), w);
}
function fbm3(x: number, y: number, z: number) {
  let a = 0.5, s = 0;
  for (let i = 0; i < 4; i++) { s += a * vnoise3(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s / 0.9375;
}

/**
 * Displaced icosphere. Every copy of a vertex gets the same displacement (it only depends on the
 * direction), so the faceted mesh has no cracks. `aH` (0..1) feeds the banded colouring.
 */
function planetGeometry(id: string, type: number, detail: number, moon: boolean) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const rnd = seeded(id);
  const off = rnd() * 50;
  const craters = Array.from({ length: type === 0 ? (moon ? 16 : 11) : type === 3 ? 6 : 0 }, () => {
    const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    return { x: r * Math.cos(t), y: z, z: r * Math.sin(t), rad: 0.16 + rnd() * 0.28, depth: 0.05 + rnd() * 0.06 };
  });
  const h = new Float32Array(pos.count);
  const nrm = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n = fbm3(v.x * 2.2 + off, v.y * 2.2 + off, v.z * 2.2 + off);
    let e = 0, hh = n;
    if (type === 1) {
      // Cloud giant: stepped horizontal bands
      const band = Math.sin(v.y * 9 + n * 4);
      e = band * 0.022; hh = 0.5 + 0.5 * band;
    } else if (type === 2) {
      // Oceans flat, continents raised as plateaus
      // Oceans flat, continents raised as terraced plateaus (two or three steps, like cut card)
      const land = n > 0.52 ? 1 : 0;
      const step = Math.floor((n - 0.52) / 0.06);
      e = land ? 0.045 + step * 0.022 : 0; hh = land ? Math.min(1, 0.55 + step * 0.14) : 0.18 + n * 0.5;
    } else if (type === 3) {
      // Volcanic: ridged crust with low glowing cracks
      const ridge = 1 - Math.abs(n * 2 - 1);
      e = (ridge - 0.5) * 0.09; hh = ridge < 0.35 ? 0.15 : 0.45 + ridge * 0.3;
    } else {
      // Rocky: terraced relief
      const t = Math.round((n - 0.5) * 9) / 9;
      e = t * 0.15; hh = n;
    }
    // Crumpled micro-relief: depends only on the direction, so shared vertices stay welded
    e += (hash3(Math.round(v.x * 400), Math.round(v.y * 400), Math.round(v.z * 400)) - 0.5) * (type === 1 ? 0.01 : 0.022);
    for (const c of craters) {
      const d = Math.hypot(v.x - c.x, v.y - c.y, v.z - c.z);
      if (d < c.rad * 1.35) {
        const k = d / c.rad;
        if (k < 1) { e -= c.depth * (1 - k * k); hh = Math.min(hh, 0.12); }
        else { const rim = Math.exp(-((k - 1.08) ** 2) / 0.01); e += c.depth * 0.45 * rim; if (rim > 0.5) hh = Math.max(hh, 0.86); }
      }
    }
    nrm.set([v.x, v.y, v.z], i * 3);
    v.multiplyScalar(1 + e);
    pos.setXYZ(i, v.x, v.y, v.z);
    h[i] = Math.max(0, Math.min(1, hh));
  }
  g.setAttribute("aH", new THREE.BufferAttribute(h, 1));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  return g;
}

const ATMO_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uLife; uniform float uStrength;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec3 vView;
void main(){
  float f = pow(1.0 - abs(dot(normalize(vN), vView)), 2.6);
  float side = 0.25 + 0.75 * max(dot(normalize(vN), normalize(-vWorld)), 0.0);
  float a = f * uLife * uStrength * side;
  gl_FragColor = vec4(uColor * a, a);
  #include <colorspace_fragment>
}`;

const STAR_FRAG = /* glsl */ `
uniform float uWarm; uniform float uTime;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec3 vView;
${NOISE}
void main(){
  vec3 n = normalize(vObj);
  float g = fbm(n * 5.0 + vec3(uTime * 0.04, uTime * 0.02, 0.0));
  float s = fbm(n * 14.0 - vec3(0.0, uTime * 0.05, 0.0));
  vec3 dim = vec3(0.36, 0.37, 0.41), amber = vec3(1.0, 0.45, 0.12), gold = vec3(1.0, 0.82, 0.45);
  vec3 c = uWarm < 0.5 ? mix(dim, amber, uWarm * 2.0) : mix(amber, gold, (uWarm - 0.5) * 2.0);
  c *= 0.65 + 0.7 * g + 0.25 * s;
  float limb = 0.55 + 0.45 * max(dot(normalize(vN), vView), 0.0);
  gl_FragColor = vec4(c * limb * (0.55 + uWarm * 1.6), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RING_FRAG = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform float uLife; uniform float uInner; uniform float uOuter;
varying vec2 vUv2; varying float vR;
${NOISE}
void main(){
  float t = (vR - uInner) / (uOuter - uInner);
  // Three flat bands with clean gaps, like cut card. Edges are anti-aliased with fwidth so the
  // ring stays crisp at any size instead of shimmering.
  float w = max(fwidth(t), 1e-4) * 1.2;
  float b1 = smoothstep(0.0, w, t) * smoothstep(0.36 + w, 0.36, t);
  float b2 = smoothstep(0.44, 0.44 + w, t) * smoothstep(0.78 + w, 0.78, t);
  float b3 = smoothstep(0.84, 0.84 + w, t) * smoothstep(1.0, 1.0 - w, t);
  vec3 c = uA * b1 + uB * b2 + mix(uA, uB, 0.5) * b3;
  float a = (b1 * 0.55 + b2 * 0.75 + b3 * 0.45) * uLife;
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const RING_VERT = /* glsl */ `
varying vec2 vUv2; varying float vR;
void main(){ vUv2 = uv; vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const STARFIELD_VERT = /* glsl */ `
attribute float aSize; attribute float aPhase; attribute vec3 aColor;
uniform float uTime; uniform float uPr;
varying vec3 vColor; varying float vTw;
void main(){
  vColor = aColor;
  vTw = 0.65 + 0.35 * sin(uTime * (0.6 + aPhase) + aPhase * 30.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPr;
  gl_Position = projectionMatrix * mv;
}`;
const STARFIELD_FRAG = /* glsl */ `
varying vec3 vColor; varying float vTw;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d);
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(vColor * a * vTw, a * vTw);
  #include <colorspace_fragment>
}`;

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aVel; attribute float aSize;
uniform float uT; uniform float uPr;
varying float vA;
void main(){
  vec3 p = position + aVel * (1.0 - pow(1.0 - uT, 3.0));
  vA = 1.0 - uT;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = min(aSize * uPr * (12.0 / -mv.z), 18.0 * uPr);
  gl_Position = projectionMatrix * mv;
}`;
const PARTICLE_FRAG = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vA;
  gl_FragColor = vec4(uColor * a, a);
  #include <colorspace_fragment>
}`;

/* ------------------------------------------------------------------------- canvas textures */

function radialTexture(stops: [number, string][], size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ringTexture(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(255,200,140,0.9)";
  g.lineWidth = size * 0.016;
  g.beginPath();
  g.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function nebulaTexture(color: string, seed: number, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) {
    const x = size * (0.25 + rnd() * 0.5), y = size * (0.25 + rnd() * 0.5), r = size * (0.15 + rnd() * 0.3);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, color.replace("ALPHA", (0.12 + rnd() * 0.1).toFixed(3)));
    grd.addColorStop(1, color.replace("ALPHA", "0"));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
  }
  // Soft round mask so the sprite never shows a square edge
  const mask = g.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size / 2);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = mask;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------------------- the engine */

type Node = {
  obj: GalaxyObject;
  pivot: THREE.Object3D; // positioned on its orbit
  body: THREE.Object3D;
  hit: THREE.Mesh;
  life: number; // animated 0..1 (dormant → restored)
  lifeTarget: number;
  up: number; // animated 0..1 (restored → upgraded)
  upTarget: number;
  angle: number;
  speed: number;
  uniforms: { uLife: { value: number } }[];
  setUp: (v: number) => void;
  orbitLine?: THREE.LineLoop;
  glow?: THREE.Sprite;
};

/** A `{ uLife: { value } }` look-alike whose setter drives non-shader materials. */
function lifeSetter(apply: (v: number) => void): { uLife: { value: number } } {
  let v = -1;
  return { uLife: { get value() { return v; }, set value(n: number) { if (Math.abs(n - v) > 0.001) { v = n; apply(n); } } } };
}

const planetType: Record<string, number> = { "planet-tisa": 0, "planet-embera": 3, "planet-mirel": 2, "planet-vella": 2, "planet-orin": 1, "moon-pip": 0 };

export function createGalaxyEngine(host: HTMLElement, opts: EngineOptions): GalaxyEngine {
  const q = Q[opts.quality];
  const reduced = opts.reducedMotion;
  const renderer = new THREE.WebGLRenderer({ antialias: q.aa, alpha: false, powerPreference: opts.quality === "high" ? "high-performance" : "default" });
  const pr = Math.min(window.devicePixelRatio || 1, q.pr);
  let curPr = pr; // lowered automatically when frames drop
  let hoverId: string | null = null;
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x07060a, 1);
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none;outline:none";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  const home = { pos: new THREE.Vector3(0, 13, 24), target: new THREE.Vector3(0, 0, 0) };
  camera.position.copy(home.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 1.2;
  controls.maxDistance = 42;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = 1.42;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;
  controls.target.copy(home.target);
  controls.update();

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(d: T) => (disposables.push(d), d);

  /* light */
  const lightColor = new THREE.Color();
  const sunLight = new THREE.PointLight(0xffd7a0, 2.2, 0, 0);
  const ambient = new THREE.AmbientLight(0x8890a8, 0.12);
  scene.add(sunLight, ambient);
  const lightUniform = { value: new THREE.Color(1, 1, 1) };

  /* starfield: two shells for parallax */
  const starUniforms = { uTime: { value: 0 }, uPr: { value: pr } };
  {
    const n = q.stars;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n), col = new Float32Array(n * 3);
    const tints = [new THREE.Color("#ffffff"), new THREE.Color("#ffe2bd"), new THREE.Color("#cfe0ff"), new THREE.Color("#ffc9a8")];
    for (let i = 0; i < n; i++) {
      const r = i % 3 === 0 ? 60 + Math.random() * 30 : 140 + Math.random() * 60;
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      size[i] = (i % 3 === 0 ? 1.6 : 1.0) + Math.random() * 1.6;
      phase[i] = Math.random();
      const c = tints[i % tints.length];
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    const m = track(new THREE.ShaderMaterial({ vertexShader: STARFIELD_VERT, fragmentShader: STARFIELD_FRAG, uniforms: starUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(new THREE.Points(g, m));
  }

  /* nebula sprites far away */
  {
    const colors = ["rgba(238,143,74,ALPHA)", "rgba(242,120,154,ALPHA)", "rgba(96,165,250,ALPHA)", "rgba(167,139,250,ALPHA)", "rgba(123,211,196,ALPHA)", "rgba(255,200,120,ALPHA)"];
    for (let i = 0; i < q.nebula; i++) {
      const tex = track(nebulaTexture(colors[i % colors.length], 1000 + i * 77));
      const mat = track(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
      const s = new THREE.Sprite(mat);
      const a = (i / q.nebula) * Math.PI * 2 + 0.6;
      s.position.set(Math.cos(a) * 110, -10 + (i % 3) * 22, Math.sin(a) * 110);
      s.scale.setScalar(90 + (i % 2) * 40);
      scene.add(s);
    }
  }

  /* the star, Solmira */
  const starU = { uWarm: { value: opts.warmth }, uTime: { value: 0 } };
  const starMesh = new THREE.Mesh(track(new THREE.SphereGeometry(1.6, q.seg, q.seg)), track(new THREE.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: STAR_FRAG, uniforms: starU })));
  scene.add(starMesh);
  const glowTex = track(radialTexture([[0, "rgba(255,255,255,1)"], [0.18, "rgba(255,240,215,0.75)"], [0.45, "rgba(255,190,120,0.18)"], [1, "rgba(255,160,90,0)"]]));
  const starGlowMat = track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const starGlow = new THREE.Sprite(starGlowMat);
  scene.add(starGlow);
  const starHit = new THREE.Mesh(track(new THREE.SphereGeometry(1.9, 12, 12)), track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })));
  starHit.userData.id = "star";
  scene.add(starHit);

  /* dust cloud from inactivity */
  const dustMat = track(new THREE.PointsMaterial({ color: 0x9a8f86, size: 0.09, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
  {
    const pos = new Float32Array(q.dust * 3);
    for (let i = 0; i < q.dust; i++) {
      const r = 2.5 + Math.random() * 14, a = Math.random() * Math.PI * 2;
      pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 1.6, Math.sin(a) * r], i * 3);
    }
    const g = track(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, dustMat));
  }

  /* shared materials and geometry */
  const sphereGeo = (seg: number) => track(new THREE.SphereGeometry(1, seg, Math.max(12, Math.round(seg * 0.75))));
  const hiSphere = sphereGeo(q.seg);
  const hitGeo = track(new THREE.SphereGeometry(1, 10, 8));
  const hitMat = track(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  const beaconGlowTex = track(radialTexture([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,220,170,0.6)"], [1, "rgba(255,180,110,0)"]], 64));
  const selTex = track(ringTexture());
  const selSprite = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: selTex, transparent: true, depthWrite: false, opacity: 0 })));
  scene.add(selSprite);

  const nodes = new Map<string, Node>();
  const pickables: THREE.Object3D[] = [starHit];
  const greyCol = new THREE.Color("#6b6966");
  const tmpCol = new THREE.Color();

  function standard(color: string, emissive = "#000000") {
    return track(new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.6, metalness: 0.35, flatShading: true }));
  }

  function makeOrbitLine(radius: number) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 128; i++) { const a = (i / 128) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)); }
    const g = track(new THREE.BufferGeometry().setFromPoints(pts));
    const m = track(new THREE.LineBasicMaterial({ color: 0xffd7a8, transparent: true, opacity: 0.06, depthWrite: false }));
    return new THREE.LineLoop(g, m);
  }

  function buildNode(o: GalaxyObject): Node {
    const pivot = new THREE.Object3D();
    const body = new THREE.Group();
    pivot.add(body);
    const uniforms: { uLife: { value: number } }[] = [];
    let setUp: (v: number) => void = () => {};
    let glow: THREE.Sprite | undefined;
    const [base, accent, atmo] = o.palette.map((h) => new THREE.Color(h));

    if (o.kind === "planet" || o.kind === "moon") {
      const u = {
        uA: { value: base }, uB: { value: accent }, uC: { value: atmo }, uLight: lightUniform,
        uLife: { value: 0 }, uDust: { value: opts.dust }, uSeed: { value: (o.id.length * 13.7) % 9 }, uType: { value: planetType[o.id] ?? 0 },
        uCity: { value: o.kind === "planet" ? 0.6 : 0 }, uTime: starU.uTime,
      };
      uniforms.push(u);
      const detail = o.kind === "moon" ? 3 : Math.min(5, q.ico + (o.size === "large" ? 1 : 0));
      const geo = track(planetGeometry(o.id, planetType[o.id] ?? 0, detail, o.kind === "moon"));
      const mesh = new THREE.Mesh(geo, track(new THREE.ShaderMaterial({ vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, uniforms: u })));
      mesh.scale.setScalar(o.radius);
      mesh.rotation.z = 0.25;
      mesh.userData.spin = 0.05 + (o.id.length % 5) * 0.015;
      body.add(mesh);
      if (o.kind === "planet") {
        const au = { uColor: { value: atmo }, uLife: { value: 0 }, uStrength: { value: 1.4 } };
        uniforms.push(au);
        const atm = new THREE.Mesh(hiSphere, track(new THREE.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: ATMO_FRAG, uniforms: au, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide })));
        atm.scale.setScalar(o.radius * 1.16);
        body.add(atm);
        // Upgrade: a ring system and brighter cities
        const inner = o.radius * 1.4, outer = o.radius * 1.95;
        const ru = { uA: { value: base }, uB: { value: atmo }, uLife: { value: 0 }, uInner: { value: inner }, uOuter: { value: outer } };
        const ring = new THREE.Mesh(track(new THREE.RingGeometry(inner, outer, 40, 1)), track(new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: ru, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
        ring.rotation.x = -Math.PI / 2 + 0.35;
        ring.rotation.y = 0.2;
        ring.visible = false;
        body.add(ring);
        // Upgrade also brings little low-poly moonlets into orbit
        const moonlets = new THREE.Group();
        const mlGeo = track(new THREE.IcosahedronGeometry(1, 1));
        const mlCols = [accent, atmo, base];
        for (let i = 0; i < 3; i++) {
          const m = new THREE.Mesh(mlGeo, track(new THREE.MeshStandardMaterial({ color: mlCols[i], flatShading: true, roughness: 0.8, metalness: 0.05 })));
          const a = (i / 3) * Math.PI * 2 + 0.4, r = o.radius * (2.5 + i * 0.35);
          m.position.set(Math.cos(a) * r, (i - 1) * o.radius * 0.25, Math.sin(a) * r);
          m.scale.setScalar(o.radius * (0.1 + 0.04 * i));
          moonlets.add(m);
        }
        moonlets.userData.spin = 0.35;
        moonlets.visible = false;
        body.add(moonlets);
        setUp = (v) => { ru.uLife.value = v; ring.visible = v > 0.01; u.uCity.value = 0.6 + 0.4 * v; ring.scale.setScalar(0.85 + 0.15 * v); moonlets.visible = v > 0.01; moonlets.scale.setScalar(Math.max(0.01, v)); };
      } else {
        setUp = (v) => { u.uCity.value = 0; mesh.scale.setScalar(o.radius * (1 + 0.15 * v)); };
      }
    } else if (o.kind === "station") {
      const hull = standard("#d9d0c4", o.palette[1]);
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(o.radius, o.radius * 0.12, 10, 40)), hull);
      ring.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(o.radius * 0.22, o.radius * 0.22, o.radius * 0.9, 16)), hull);
      const spokeGeo = track(new THREE.BoxGeometry(o.radius * 2, o.radius * 0.05, o.radius * 0.05));
      const s1 = new THREE.Mesh(spokeGeo, hull), s2 = new THREE.Mesh(spokeGeo, hull);
      s2.rotation.y = Math.PI / 2;
      const panelMat = standard("#2b3a52", "#6ea8ff");
      const panelGeo = track(new THREE.BoxGeometry(o.radius * 1.4, o.radius * 0.02, o.radius * 0.5));
      const p1 = new THREE.Mesh(panelGeo, panelMat), p2 = new THREE.Mesh(panelGeo, panelMat);
      p1.position.y = o.radius * 0.6; p2.position.y = -o.radius * 0.6;
      p1.visible = p2.visible = false;
      body.add(ring, hub, s1, s2, p1, p2);
      body.userData.spin = 0.25;
      uniforms.push(lifeSetter((v) => { hull.color.copy(greyCol).lerp(tmpCol.set("#efe6da"), v); hull.emissiveIntensity = v * 0.35; }));
      setUp = (v) => { p1.visible = p2.visible = v > 0.01; panelMat.emissiveIntensity = v * 0.6; p1.scale.x = p2.scale.x = Math.max(0.01, v); };
    } else if (o.kind === "satellite" || o.kind === "module") {
      const mat = standard("#cfc6ba", o.palette[1]);
      if (o.kind === "satellite") {
        const core = new THREE.Mesh(track(new THREE.BoxGeometry(o.radius, o.radius, o.radius * 1.4)), mat);
        const pm = standard("#24344d", o.palette[1]);
        const pg = track(new THREE.BoxGeometry(o.radius * 2.4, o.radius * 0.08, o.radius));
        const a = new THREE.Mesh(pg, pm), b = new THREE.Mesh(pg, pm);
        a.position.x = o.radius * 1.8; b.position.x = -o.radius * 1.8;
        body.add(core, a, b);
        setUp = (v) => { pm.emissiveIntensity = 0.2 + v * 0.6; a.scale.x = b.scale.x = 1 + v * 0.5; };
        uniforms.push(lifeSetter((v) => { mat.color.copy(greyCol).lerp(tmpCol.set("#f1e9df"), v); mat.emissiveIntensity = v * 0.3; pm.emissiveIntensity = v * 0.4; }));
      } else {
        const torus = new THREE.Mesh(track(new THREE.TorusGeometry(o.radius * 1.2, o.radius * 0.35, 8, 20)), mat);
        torus.rotation.x = Math.PI / 2;
        body.add(torus);
        uniforms.push(lifeSetter((v) => { mat.color.copy(greyCol).lerp(tmpCol.set(o.palette[0]), v); mat.emissiveIntensity = v * 0.7; }));
        setUp = (v) => { torus.scale.setScalar(1 + v * 0.4); };
      }
      body.userData.spin = 0.4;
    } else if (o.kind === "beacon") {
      const mat = standard("#77736e", o.palette[1]);
      const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(o.radius, 0)), mat);
      core.scale.y = 1.6;
      body.add(core);
      body.userData.spin = 0.8;
      glow = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: beaconGlowTex, color: new THREE.Color(o.palette[1]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })));
      glow.scale.setScalar(o.radius * 9);
      pivot.add(glow);
      const g = glow;
      uniforms.push(lifeSetter((v) => { mat.color.copy(greyCol).lerp(tmpCol.set(o.palette[0]), v); mat.emissiveIntensity = v * 1.4; }));
      setUp = (v) => { g.scale.setScalar(o.radius * (9 + v * 6)); };
    } else if (o.kind === "belt") {
      const n = q.belt;
      const geo = track(new THREE.IcosahedronGeometry(1, 0));
      const mat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05, flatShading: true }));
      const inst = new THREE.InstancedMesh(geo, mat, n);
      const data: { a: number; r: number; y: number; s: number; keep: boolean; spin: number }[] = [];
      for (let i = 0; i < n; i++) data.push({ a: Math.random() * Math.PI * 2, r: o.orbit + (Math.random() - 0.5) * 1.1, y: (Math.random() - 0.5) * 0.35, s: 0.025 + Math.random() ** 3 * 0.11, keep: Math.random() < 0.38, spin: Math.random() * 6 });
      const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
      const warm = new THREE.Color(o.palette[1]), stone = new THREE.Color(o.palette[0]);
      const write = (life: number, up: number, t: number) => {
        for (let i = 0; i < n; i++) {
          const d = data[i];
          const shrink = d.keep ? 1 : Math.max(0, 1 - life * 1.15);
          const a = d.a + t * (0.012 + 0.01 * (1 - life));
          v3.set(Math.cos(a) * d.r, d.y * (1 - life * 0.6), Math.sin(a) * d.r);
          e.set(d.spin + t * 0.2, d.spin * 2, 0);
          qt.setFromEuler(e);
          sc.setScalar(d.s * shrink);
          m4.compose(v3, qt, sc);
          inst.setMatrixAt(i, m4);
          inst.setColorAt(i, tmpCol.copy(greyCol).lerp(d.keep && up > 0.5 && i % 7 === 0 ? warm : stone, life));
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      };
      write(0, 0, 0);
      body.add(inst);
      body.userData.belt = write;
      setUp = () => {};
      pivot.userData.isBelt = true;
    }

    // Hit proxy (bigger than tiny objects so they are easy to tap)
    const hit = new THREE.Mesh(o.kind === "belt" ? track(new THREE.TorusGeometry(o.orbit, 0.55, 6, 64)) : hitGeo, hitMat);
    if (o.kind === "belt") hit.rotation.x = Math.PI / 2;
    else hit.scale.setScalar(Math.max(o.radius * 1.5, 0.32));
    hit.userData.id = o.id;
    if (o.kind === "belt") scene.add(hit); else pivot.add(hit);
    pickables.push(hit);

    const angle = o.angle;
    const speed = o.kind === "belt" ? 0 : (o.parent ? 0.35 : 0.9) / Math.pow(Math.max(o.orbit, 0.5), 1.5) * 0.25;
    return { obj: o, pivot, body, hit, life: 0, lifeTarget: 0, up: 0, upTarget: 0, angle, speed, uniforms, setUp, glow };
  }

  // Planets and moons are drawn chunkier than the catalog radius (the low-poly look needs size);
  // children orbit just outside their (scaled) parent.
  const PLANET_SCALE = 1.6;
  const scaled = GALAXY_CATALOG.map((o) => ({ ...o, radius: o.kind === "planet" || o.kind === "moon" ? o.radius * PLANET_SCALE : o.radius }));
  const byId = new Map(scaled.map((o) => [o.id, o]));
  for (const o of scaled) if (o.parent) { const par = byId.get(o.parent); if (par) o.orbit = par.radius + o.orbit * 0.8; }
  for (const o of scaled) nodes.set(o.id, buildNode(o));
  for (const n of nodes.values()) {
    const parent = n.obj.parent ? nodes.get(n.obj.parent) : undefined;
    if (n.obj.kind === "belt") { scene.add(n.pivot); continue; }
    (parent ? parent.pivot : scene).add(n.pivot);
    if (!parent) { n.orbitLine = makeOrbitLine(n.obj.orbit); scene.add(n.orbitLine); }
  }

  function applyLevels(levels: Record<string, GalaxyLevel>, instant: boolean) {
    for (const n of nodes.values()) {
      const l = levels[n.obj.id] ?? 0;
      n.lifeTarget = l >= 1 ? 1 : 0;
      n.upTarget = l >= 2 ? 1 : 0;
      if (instant) { n.life = n.lifeTarget; n.up = n.upTarget; }
    }
  }
  applyLevels(opts.levels, true);

  /* ships travelling between restored worlds */
  const shipTex = beaconGlowTex;
  type Ship = { sprite: THREE.Sprite; from: string; to: string; t: number; speed: number };
  const ships: Ship[] = [];
  for (let i = 0; i < q.ships; i++) {
    const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: shipTex, color: 0xffe3b8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })));
    s.scale.setScalar(0.22);
    scene.add(s);
    ships.push({ sprite: s, from: "", to: "", t: 1, speed: 0.08 + Math.random() * 0.08 });
  }

  /* restore burst */
  type Burst = { points: THREE.Points; u: { uT: { value: number } }; flash: THREE.Sprite; t: number };
  const bursts: Burst[] = [];
  function spawnBurst(at: THREE.Vector3, color: THREE.Color, scale: number) {
    const n = opts.quality === "low" ? 80 : 220;
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y, at.z], i * 3);
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = scale * (1.2 + Math.random() * 2.4);
      vel.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      size[i] = 0.8 + Math.random() * 1.8;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    const u = { uT: { value: 0 }, uPr: { value: pr }, uColor: { value: color.clone() } };
    const m = new THREE.ShaderMaterial({ vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(g, m);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 1 }));
    flash.position.copy(at);
    scene.add(points, flash);
    bursts.push({ points, u, flash, t: 0 });
  }

  /* camera flight */
  let focusId: string | null = null;
  const viewOff = { x: 0, y: 0 };
  let flight: { t: number; fromPos: THREE.Vector3; fromTarget: THREE.Vector3; toId: string | null } | null = null;
  const lastFocusPos = new THREE.Vector3();
  const wp = new THREE.Vector3();

  function worldPos(id: string | null, out: THREE.Vector3) {
    if (!id || id === "star") return out.set(0, 0, 0);
    const n = nodes.get(id);
    if (!n) return out.set(0, 0, 0);
    if (n.obj.kind === "belt") return out.set(Math.cos(0.6) * n.obj.orbit, 0, Math.sin(0.6) * n.obj.orbit);
    return n.pivot.getWorldPosition(out);
  }
  function viewDistance(id: string | null) {
    if (!id) return 0;
    if (id === "star") return 7;
    const n = nodes.get(id)!;
    if (n.obj.kind === "belt") return 6;
    return Math.max(1.4, n.obj.radius * 6.5);
  }

  /* picking */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down: { x: number; y: number } | null = null;
  function pick(ev: PointerEvent) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    const nonBelt = hits.find((h) => h.object.userData.id !== "belt-clear");
    return ((nonBelt ?? hits[0]).object.userData.id as string) ?? null;
  }
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const id = pick(e);
    if (id) opts.onSelect(id);
  };
  let hoverRaf = 0;
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; const id = pick(e); renderer.domElement.style.cursor = id ? "pointer" : "grab"; if (id !== hoverId) { hoverId = id; opts.onHover?.(id); } });
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointermove", onMove);

  /* atmosphere (streak warmth + dust) */
  let warmth = opts.warmth, warmthTarget = opts.warmth, dust = opts.dust;
  function applyAtmosphere() {
    starU.uWarm.value = warmth;
    lightColor.setRGB(0.55, 0.58, 0.66).lerp(tmpCol.setRGB(1.0, 0.84, 0.64), warmth);
    lightUniform.value.copy(lightColor).multiplyScalar(0.55 + 0.75 * warmth);
    sunLight.color.copy(lightColor);
    sunLight.intensity = 1.2 + 2.2 * warmth;
    starGlowMat.color.copy(lightColor);
    starGlowMat.opacity = 0.35 + 0.65 * warmth;
    starGlow.scale.setScalar(6 + 9 * warmth);
    dustMat.opacity = dust * 0.55;
    for (const n of nodes.values()) for (const u of n.uniforms) { const d = (u as unknown as { uDust?: { value: number } }).uDust; if (d) d.value = dust; }
  }
  applyAtmosphere();

  /* sizing */
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the whole system on narrow screens
    // Portrait screens look more from above so the round system fills the width
    if (camera.aspect < 0.8) home.pos.set(0, 35, 25);
    else if (camera.aspect < 1.2) home.pos.set(0, 20, 26);
    else home.pos.set(0, 11.5, 21.5);
    camera.updateProjectionMatrix();
    if (!focusId && !flight) { camera.position.copy(home.pos); controls.update(); }
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  /* render loop: paused when hidden or off-screen */
  let visible = true;
  const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true; });
  io.observe(host);
  const clock = new THREE.Clock();
  let raf = 0, t = 0, readySent = false, frames = 0, fpsT = 0;

  function step() {
    raf = requestAnimationFrame(step);
    if (!visible || document.hidden) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    const motion = reduced ? 0 : 1;
    t += dt * motion;
    starU.uTime.value = t;
    starUniforms.uTime.value = t;

    warmth += (warmthTarget - warmth) * Math.min(1, dt * 2);
    applyAtmosphere();

    for (const n of nodes.values()) {
      const k = reduced ? 1 : Math.min(1, dt * 1.2);
      n.life += (n.lifeTarget - n.life) * k;
      n.up += (n.upTarget - n.up) * k;
      for (const u of n.uniforms) u.uLife.value = n.life;
      n.setUp(n.up);
      if (n.obj.kind === "belt") {
        (n.body.userData.belt as (l: number, u: number, t: number) => void)(n.life, n.up, t);
      } else {
        n.angle += n.speed * dt * motion;
        n.pivot.position.set(Math.cos(n.angle) * n.obj.orbit, 0, Math.sin(n.angle) * n.obj.orbit);
        for (const c of n.body.children) if (c.userData.spin) c.rotation.y += c.userData.spin * dt * motion;
        if (n.body.userData.spin) n.body.rotation.y += n.body.userData.spin * dt * motion;
        if (n.glow) n.glow.material.opacity = n.life * (0.65 + 0.3 * Math.sin(t * 2 + n.angle * 5));
      }
      if (n.orbitLine) (n.orbitLine.material as THREE.LineBasicMaterial).opacity = 0.05 + 0.13 * n.life;
    }
    starMesh.rotation.y += dt * 0.03 * motion;

    // Ships fly between restored worlds (more once Haven Station is running)
    const alive = [...nodes.values()].filter((n) => n.life > 0.95 && n.obj.kind !== "belt").map((n) => n.obj.id);
    const station = (nodes.get("station-haven")?.life ?? 0) > 0.95;
    const active = alive.length >= 2 ? Math.min(ships.length, station ? ships.length : 2) : 0;
    ships.forEach((s, i) => {
      const mat = s.sprite.material as THREE.SpriteMaterial;
      if (i >= active || reduced) { mat.opacity = 0; return; }
      if (s.t >= 1) { s.from = alive[Math.floor(Math.random() * alive.length)]; do { s.to = alive[Math.floor(Math.random() * alive.length)]; } while (s.to === s.from); s.t = 0; }
      s.t = Math.min(1, s.t + dt * s.speed);
      const a = worldPos(s.from, new THREE.Vector3()), b = worldPos(s.to, wp);
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y += a.distanceTo(b) * 0.25;
      const tt = s.t, it = 1 - tt;
      s.sprite.position.set(it * it * a.x + 2 * it * tt * mid.x + tt * tt * b.x, it * it * a.y + 2 * it * tt * mid.y + tt * tt * b.y, it * it * a.z + 2 * it * tt * mid.z + tt * tt * b.z);
      mat.opacity = Math.sin(Math.PI * tt) * 0.9;
    });

    // Bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.t += dt / 1.6;
      b.u.uT.value = Math.min(1, b.t);
      const f = b.flash.material as THREE.SpriteMaterial;
      f.opacity = Math.max(0, 1 - b.t * 1.6);
      b.flash.scale.setScalar(0.5 + b.t * 6);
      if (b.t >= 1) {
        scene.remove(b.points, b.flash);
        b.points.geometry.dispose(); (b.points.material as THREE.Material).dispose(); f.dispose();
        bursts.splice(i, 1);
      }
    }

    // Camera: fly to the focused object, then follow it along its orbit
    const fp = worldPos(focusId, new THREE.Vector3());
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / (reduced ? 0.001 : 1.3));
      const e = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
      let toPos: THREE.Vector3, toTarget: THREE.Vector3;
      if (flight.toId) {
        const dist = viewDistance(flight.toId);
        // Look from the star's side (rotated a little) so the lit hemisphere faces the camera
        const dir = flight.toId === "star" ? flight.fromPos.clone().setY(0).normalize() : fp.clone().setY(0).normalize().negate().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.6);
        if (!isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0, 0, 1);
        toPos = fp.clone().add(dir.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.45, 0));
        toTarget = fp;
      } else { toPos = home.pos; toTarget = home.target; }
      camera.position.lerpVectors(flight.fromPos, toPos, e);
      controls.target.lerpVectors(flight.fromTarget, toTarget, e);
      if (flight.t >= 1) flight = null;
      lastFocusPos.copy(fp);
    } else if (focusId) {
      const d = fp.clone().sub(lastFocusPos);
      camera.position.add(d);
      controls.target.add(d);
      lastFocusPos.copy(fp);
    }
    controls.enabled = !flight;
    // Keep the focused object clear of the info panel: side panel on wide screens, bottom sheet on narrow
    {
      const w = host.clientWidth, h = host.clientHeight, wide = window.innerWidth >= 1024;
      const tx = focusId && wide ? Math.min(200, w * 0.15) : 0;
      const ty = focusId && !wide ? h * 0.22 : 0;
      viewOff.x += (tx - viewOff.x) * Math.min(1, dt * 4);
      viewOff.y += (ty - viewOff.y) * Math.min(1, dt * 4);
      if (Math.abs(viewOff.x) > 0.5 || Math.abs(viewOff.y) > 0.5) camera.setViewOffset(w, h, viewOff.x, viewOff.y, w, h);
      else if (camera.view?.enabled) camera.clearViewOffset();
    }
    controls.update();

    // Selection ring
    const sm = selSprite.material as THREE.SpriteMaterial;
    if (focusId) {
      selSprite.position.copy(fp);
      const r = focusId === "star" ? 2.2 : nodes.get(focusId)!.obj.kind === "belt" ? 0.8 : Math.max(0.25, nodes.get(focusId)!.obj.radius * 2.2);
      selSprite.scale.setScalar(r * 2 * (1 + 0.04 * Math.sin(t * 3)));
      sm.opacity += (0.6 - sm.opacity) * Math.min(1, dt * 4);
    } else sm.opacity += (0 - sm.opacity) * Math.min(1, dt * 4);

    renderer.render(scene, camera);
    if (!readySent) {
      readySent = true;
      const gl = renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      opts.onReady({ renderer: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "webgl" });
    }
    // Floating name label (hovered object first, else the focused one)
    const lid = hoverId ?? focusId;
    if (opts.label) {
      if (lid) {
        const lp = worldPos(lid, new THREE.Vector3());
        const lr = lid === "star" ? 1.9 : nodes.get(lid)?.obj.kind === "belt" ? 0.6 : (nodes.get(lid)?.obj.radius ?? 0.2) * 1.5 + 0.12;
        lp.y += lr;
        lp.project(camera);
        const vis = lp.z < 1 && Math.abs(lp.x) < 1.05 && Math.abs(lp.y) < 1.05;
        opts.label.style.opacity = vis ? "1" : "0";
        opts.label.style.transform = `translate(${((lp.x + 1) / 2) * host.clientWidth}px, ${((1 - lp.y) / 2) * host.clientHeight}px) translate(-50%, -130%)`;
      } else opts.label.style.opacity = "0";
    }
    frames++; fpsT += dt;
    if (fpsT >= 2) {
      const fps = frames / fpsT;
      // Adaptive resolution: trade sharpness for smoothness on slower devices, and back
      if (fps < 45 && curPr > 1) curPr = Math.max(1, curPr - 0.25);
      else if (fps > 58 && curPr < pr) curPr = Math.min(pr, curPr + 0.25);
      if (curPr !== renderer.getPixelRatio()) { renderer.setPixelRatio(curPr); renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), false); }
      opts.onFps?.(Math.round(fps), curPr);
      frames = 0; fpsT = 0;
    }
  }
  raf = requestAnimationFrame(step);

  return {
    setLevels(levels) { applyLevels(levels, false); },
    setAtmosphere(w, d) { warmthTarget = w; dust = d; },
    focus(id) {
      if (id === focusId && !flight) return;
      flight = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toId: id };
      focusId = id;
    },
    celebrate(id) {
      const n = nodes.get(id);
      if (!n) return;
      const at = worldPos(id, new THREE.Vector3());
      spawnBurst(at, new THREE.Color(n.obj.palette[1]), n.obj.kind === "belt" ? 1.5 : Math.max(0.35, n.obj.radius * 1.6));
      if (reduced) { n.life = n.lifeTarget; n.up = n.upTarget; }
    },
    dispose() {
      cancelAnimationFrame(raf);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      for (const b of bursts) { b.points.geometry.dispose(); (b.points.material as THREE.Material).dispose(); (b.flash.material as THREE.Material).dispose(); }
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
