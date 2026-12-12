"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlanetBody } from "@/lib/game/planets";
import { drawPlanet, faceSpin } from "./planet-sprite";
import type { GlobeView } from "./planet-three";

/**
 * Big interactive planet for the detail page: three.js when WebGL works, otherwise the software
 * renderer. Drag (mouse or touch) or arrow keys turn it; it spins slowly on its own unless the user
 * prefers reduced motion.
 */
export function PlanetGlobe({ body }: { body: PlanetBody }) {
  const t = useTranslations("planets");
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const swCanvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<GlobeView | null>(null);
  const [mode, setMode] = useState<"loading" | "webgl" | "2d">("loading");
  const sw = useRef({ angle: faceSpin(body), v: 0 });

  // WebGL first
  useEffect(() => {
    let cancelled = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hq = window.innerWidth >= 768 && (navigator.hardwareConcurrency ?? 4) >= 4;
    import("./planet-three").then(({ createGlobe }) => {
      if (cancelled || !glCanvas.current) return;
      try {
        view.current = createGlobe(glCanvas.current, body, { reducedMotion: reduced, hq });
        setMode("webgl");
      } catch {
        setMode("2d");
      }
    }).catch(() => { if (!cancelled) setMode("2d"); });
    return () => { cancelled = true; view.current?.dispose(); view.current = null; };
  }, [body]);

  // Software fallback
  useEffect(() => {
    if (mode !== "2d") return;
    const c = swCanvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const px = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1)) || 320;
    c.width = px; c.height = px;
    let raf = 0, last = performance.now(), acc = 1;
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now; acc += dt;
      const s = sw.current;
      if (!reduced) s.angle += dt * 0.18;
      s.angle += s.v; s.v *= 0.9;
      if (acc > 1 / 24) { acc = 0; drawPlanet(ctx, body, px, s.angle, 512); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, body]);

  const drag = useRef<{ x: number; y: number } | null>(null);
  function nudge(dx: number, dy: number) {
    if (view.current) view.current.nudge(dx, dy);
    else sw.current.v += dx;
  }
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as Element).setPointerCapture(e.pointerId); view.current?.setAuto(false); },
    onPointerMove: (e: React.PointerEvent) => {
      if (!drag.current) return;
      const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
      drag.current = { x: e.clientX, y: e.clientY };
      nudge(dx * 0.004, dy * 0.002);
    },
    onPointerUp: () => { drag.current = null; view.current?.setAuto(true); },
    onPointerCancel: () => { drag.current = null; view.current?.setAuto(true); },
    onKeyDown: (e: React.KeyboardEvent) => {
      const k = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key];
      if (k) { e.preventDefault(); nudge(k[0], k[1]); }
    },
  };

  const name = t(`bodies.${body.id}.name`);
  return (
    <div className="relative aspect-square w-full touch-none select-none" data-testid="planet-globe" data-mode={mode}>
      <canvas ref={glCanvas} {...handlers} tabIndex={0} role="img" aria-label={`${name}. ${t("drag")}`}
        className={`absolute inset-0 size-full cursor-grab rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#f5c451] active:cursor-grabbing ${mode === "2d" ? "hidden" : ""}`} />
      {mode === "2d" ? (
        <canvas ref={swCanvas} {...handlers} tabIndex={0} role="img" aria-label={`${name}. ${t("drag")}`}
          className="absolute inset-0 size-full cursor-grab rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#f5c451] active:cursor-grabbing" />
      ) : null}
      {mode === "loading" ? (
        <div className="absolute inset-0 grid place-items-center" role="status">
          <span className="text-[13px] text-[#b8ab9c]">{t("loading3d")}</span>
        </div>
      ) : null}
    </div>
  );
}
