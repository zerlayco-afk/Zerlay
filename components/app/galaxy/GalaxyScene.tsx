"use client";

import { useEffect, useRef, useState } from "react";
import type { GalaxyLevel } from "@/lib/game/galaxy";
import type { GalaxyEngine, Quality } from "./engine";

type Props = {
  quality: Quality;
  reducedMotion: boolean;
  levels: Record<string, GalaxyLevel>;
  warmth: number;
  dust: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onReady: (info: { renderer: string }) => void;
  onError: () => void;
  /** Changes each time a restore succeeds; triggers the flash and particles. */
  celebrate: { id: string; n: number } | null;
  /** Display name for the floating 3D label. */
  nameOf: (id: string) => string;
};

/** Thin React wrapper: the engine (and three.js) is loaded only when the 3D view is shown. */
export function GalaxyScene(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GalaxyEngine | null>(null);
  const label = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const latest = useRef(p);
  latest.current = p;

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const { createGalaxyEngine } = await import("./engine");
        if (disposed || !host.current) return;
        const cur = latest.current;
        engine.current = createGalaxyEngine(host.current, {
          quality: cur.quality, reducedMotion: cur.reducedMotion, levels: cur.levels, warmth: cur.warmth, dust: cur.dust,
          onSelect: (id) => latest.current.onSelect(id),
          onReady: (info) => {
            host.current?.setAttribute("data-ready", "1");
            host.current?.setAttribute("data-renderer", info.renderer);
            latest.current.onReady(info);
          },
          onFps: (fps, pr) => { host.current?.setAttribute("data-fps", String(fps)); host.current?.setAttribute("data-pr", String(pr)); },
          label: label.current,
          onHover: setHover,
        });
        if (cur.selected) engine.current.focus(cur.selected);
      } catch {
        if (!disposed) latest.current.onError();
      }
    })();
    return () => { disposed = true; engine.current?.dispose(); engine.current = null; };
  }, [p.quality, p.reducedMotion]);

  useEffect(() => { engine.current?.setLevels(p.levels); }, [p.levels]);
  useEffect(() => { engine.current?.setAtmosphere(p.warmth, p.dust); }, [p.warmth, p.dust]);
  useEffect(() => { engine.current?.focus(p.selected); }, [p.selected]);

  useEffect(() => { if (p.celebrate) engine.current?.celebrate(p.celebrate.id); }, [p.celebrate]);

  const shown = hover ?? p.selected;
  return (
    <>
      <div ref={host} className="absolute inset-0" data-galaxy-canvas="" />
      <div ref={label} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[12px] font-medium text-[#f6ede2] opacity-0 backdrop-blur-sm transition-opacity duration-200">
        {shown ? p.nameOf(shown) : ""}
      </div>
    </>
  );
}
