/**
 * WebGL planet for the detail page (three.js, loaded only there). Same procedural surface as the cards,
 * at higher resolution, with real lighting, Earth's cloud layer, rings and an atmosphere glow.
 */
import * as THREE from "three";
import type { PlanetBody } from "@/lib/game/planets";
import { planetSurface, ringProfile } from "./planet-texture";
import { faceSpin } from "./planet-sprite";

export type GlobeView = { dispose: () => void; setAuto: (on: boolean) => void; nudge: (dx: number, dy: number) => void };

function surfaceTexture(body: PlanetBody, w: number): { map: THREE.Texture; clouds?: THREE.Texture } {
  const s = planetSurface(body, w);
  const c = document.createElement("canvas");
  c.width = s.width; c.height = s.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.width, s.height), 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  let clouds: THREE.Texture | undefined;
  if (s.clouds) {
    const cc = document.createElement("canvas");
    cc.width = s.width; cc.height = s.height;
    const img = new ImageData(s.width, s.height);
    for (let i = 0; i < s.clouds.length; i++) { img.data[i * 4] = 255; img.data[i * 4 + 1] = 255; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = s.clouds[i]; }
    cc.getContext("2d")!.putImageData(img, 0, 0);
    clouds = new THREE.CanvasTexture(cc);
    clouds.colorSpace = THREE.SRGBColorSpace;
  }
  return { map, clouds };
}

/** Throws if WebGL is unavailable; the caller falls back to the 2D renderer. */
export function createGlobe(canvas: HTMLCanvasElement, body: PlanetBody, opts: { reducedMotion: boolean; hq: boolean }): GlobeView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const extent = Math.max(body.look.ring?.outer ?? 1, body.look.stretch ?? 1) * (body.look.halo ? 1.42 : 1.28);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const dist = extent / Math.tan((15 * Math.PI) / 180);
  camera.position.set(0, Math.sin(0.32) * dist, Math.cos(0.32) * dist);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
  sun.position.set(-5, 2.4, 4);
  scene.add(sun);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = (-body.look.tilt * Math.PI) / 180;
  scene.add(tiltGroup);
  const spinGroup = new THREE.Group();
  tiltGroup.add(spinGroup);

  const geo = new THREE.SphereGeometry(1, 96, 64);
  const first = surfaceTexture(body, 512);
  const mat = new THREE.MeshStandardMaterial({ map: first.map, roughness: 0.95, metalness: 0 });
  const globe = new THREE.Mesh(geo, mat);
  if (body.look.stretch) globe.scale.set(body.look.stretch, 1, 1);
  spinGroup.add(globe);
  let cloudMesh: THREE.Mesh | null = null;
  if (first.clouds) {
    cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64), new THREE.MeshStandardMaterial({ map: first.clouds, transparent: true, depthWrite: false, roughness: 1 }));
    spinGroup.add(cloudMesh);
  }
  // Start with the recognisable side facing the camera (same convention as the cards).
  spinGroup.rotation.y = -faceSpin(body);

  let ringMesh: THREE.Mesh | null = null;
  if (body.look.ring) {
    const r = body.look.ring;
    const prof = ringProfile(body);
    const tex = new THREE.DataTexture(prof, 256, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    const rg = new THREE.RingGeometry(r.inner, r.outer, 160, 1);
    const pos = rg.attributes.position, uv = rg.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const d = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (d - r.inner) / (r.outer - r.inner), 0.5);
    }
    ringMesh = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0xe6e0d6 }));
    ringMesh.rotation.x = -Math.PI / 2;
    tiltGroup.add(ringMesh);
  }

  if (body.look.halo) {
    const hc = document.createElement("canvas");
    hc.width = hc.height = 128;
    const g = hc.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 46, 64, 64, 64);
    grd.addColorStop(0, `${body.look.halo}55`);
    grd.addColorStop(1, `${body.look.halo}00`);
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.scale.set(2.5, 2.5, 1);
    sprite.renderOrder = -1;
    scene.add(sprite);
  }

  let auto = !opts.reducedMotion;
  let vx = 0, vy = 0;
  let frame = 0;
  let last = performance.now();
  let disposed = false;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function tick(now: number) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (auto) spinGroup.rotation.y += dt * 0.18;
    spinGroup.rotation.y += vx; vx *= 0.9;
    tiltGroup.rotation.x = Math.max(-0.6, Math.min(0.6, tiltGroup.rotation.x + vy)); vy *= 0.9;
    if (cloudMesh) cloudMesh.rotation.y += dt * 0.02;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  // Sharper surface once the page is idle (desktop / strong devices).
  if (opts.hq) {
    const idle = (cb: () => void) => ("requestIdleCallback" in window ? (window as Window & { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(cb) : setTimeout(cb, 300));
    idle(() => {
      if (disposed) return;
      const hq = surfaceTexture(body, 1024);
      mat.map?.dispose(); mat.map = hq.map; mat.needsUpdate = true;
      if (cloudMesh && hq.clouds) { const m = cloudMesh.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.map = hq.clouds; m.needsUpdate = true; }
    });
  }

  return {
    setAuto: (on) => { auto = on && !opts.reducedMotion; },
    nudge: (dx, dy) => { vx += dx; vy += dy; },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mt = m.material as THREE.Material & { map?: THREE.Texture } | undefined;
        if (mt) { mt.map?.dispose(); mt.dispose(); }
      });
      renderer.dispose();
    },
  };
}
