"use client";

import { useEffect, useRef } from "react";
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
};

/** Thin React wrapper: the engine (and three.js) is loaded only when the 3D view is shown. */
export function GalaxyScene(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GalaxyEngine | null>(null);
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
          onFps: (fps) => host.current?.setAttribute("data-fps", String(fps)),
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

  return <div ref={host} className="absolute inset-0" data-galaxy-canvas="" />;
}
