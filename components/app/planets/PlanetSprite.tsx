"use client";

import { useEffect, useRef } from "react";
import type { PlanetBody } from "@/lib/game/planets";
import { drawPlanet, faceSpin } from "./planet-sprite";

/** Surface resolution for cards: sharp enough at 150 CSS px, cheap enough for 13 cards on a phone. */
const TEX = 256;

/** Cards draw one per animation frame, so a full grid never blocks the page in one long task. */
const queue: (() => void)[] = [];
let pumping = false;
function enqueue(fn: () => void) {
  queue.push(fn);
  if (pumping) return;
  pumping = true;
  const pump = () => {
    const next = queue.shift();
    if (next) next();
    if (queue.length) requestAnimationFrame(pump); else pumping = false;
  };
  requestAnimationFrame(pump);
}

/**
 * A planet card's 3D art (software-rendered, see planet-sprite.ts). Draws once after mounting; while `spinning` is true (card hovered / focused) it turns slowly, unless the user prefers
 * reduced motion. `dim` shows an undiscovered planet as a dark silhouette.
 */
export function PlanetSprite({ body, size, spinning = false, dim = false, className = "" }: {
  body: PlanetBody; size: number; spinning?: boolean; dim?: boolean; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const angle = useRef(faceSpin(body));
  const visible = useRef(false);
  const drawn = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const px = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    c.width = px; c.height = px; // resizing clears the canvas
    drawn.current = false;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let alive = true;
    const draw = () => { if (alive && !drawn.current) { drawPlanet(ctx, body, px, angle.current, TEX); drawn.current = true; } };
    // Every card is drawn (one per frame, so the page stays responsive); visibility only gates spinning.
    enqueue(draw);
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; }, { rootMargin: "200px" });
    io.observe(c);
    return () => { alive = false; io.disconnect(); };
  }, [body, size]);

  useEffect(() => {
    if (!spinning) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now; acc += dt;
      angle.current += dt * 0.6;
      if (acc > 1 / 30 && visible.current) { acc = 0; drawPlanet(ctx, body, c.width, angle.current, TEX); drawn.current = true; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spinning, body]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`block transition-[filter,opacity] duration-500 ${dim ? "opacity-30 brightness-[0.35] grayscale" : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
