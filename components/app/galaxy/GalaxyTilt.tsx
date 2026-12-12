"use client";

import { useState, type ReactNode } from "react";
import { findItem, type Placement } from "@/lib/game/galaxy-items";
import { ItemArt } from "./ItemArt";

type Inst = { id: string; item_id: string };

/**
 * 3D preview of a galaxy layout with plain CSS transforms (no WebGL, so it runs on any phone): the map
 * becomes a tilted disc that turns slowly, and every object stands up facing the viewer, lifted by its
 * height (z). Read-only; editing happens on the flat map. Motion stops for prefers-reduced-motion.
 */
export function GalaxyTilt({ placements, inventory, nebula, tint, accent, label, prefix }: {
  placements: Placement[]; inventory: Inst[]; nebula: string; tint: string; accent: string; label: string; prefix: string;
}) {
  return (
    <div role="img" aria-label={label} data-testid="galaxy-3d" className="gt-scene relative mx-auto aspect-[4/3] w-full max-w-[640px] overflow-hidden rounded-2xl border border-line bg-[#07060a]">
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: `radial-gradient(1px 1px at 15% 20%, ${tint}, transparent), radial-gradient(1px 1px at 80% 12%, ${tint}, transparent), radial-gradient(1.5px 1.5px at 60% 88%, ${tint}, transparent), radial-gradient(1px 1px at 90% 55%, ${tint}, transparent), radial-gradient(1px 1px at 6% 70%, ${tint}, transparent)` }} />
      <div className="gt-disc absolute left-[10%] top-[6%] aspect-square w-[80%] rounded-full"
        style={{ background: `radial-gradient(closest-side, ${nebula}, transparent 92%)`, boxShadow: `inset 0 0 0 1px ${tint}22` }}>
        <span className="absolute left-1/2 top-1/2 size-[12%] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${accent} 40%, transparent 70%)`, boxShadow: `0 0 40px ${accent}` }} aria-hidden="true" />
        {placements.map((p) => {
          const inst = inventory.find((x) => x.id === p.id);
          const item = inst ? findItem(inst.item_id) : undefined;
          if (!item) return null;
          const pct = 15 * p.scale * (0.7 + item.visual.size * 0.3);
          return (
            <span key={p.id} data-tilt={item.id} className="gt-pos absolute" style={{ left: `${((p.x + 1) / 2) * 100}%`, top: `${((p.y + 1) / 2) * 100}%`, width: `${pct}%`, aspectRatio: "1" }}>
              <span className="absolute inset-[34%] rounded-full bg-black/35 blur-[4px]" aria-hidden="true" />
              <span className="gt-lift absolute inset-0" style={{ ["--lift" as string]: `${2 + (p.z + 0.3) * 30}px` }}>
                <span className="gt-counter absolute inset-0">
                  <span className="gt-face absolute inset-0">
                    <span className="absolute inset-0" style={{ transform: `rotate(${p.rot}deg)` }}>
                      <ItemArt id={`${prefix}-${p.id}`} kind={item.kind} visual={item.visual} fill />
                    </span>
                  </span>
                </span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Flat / 3D switch around a flat map (editor or visit page). */
export function FlatOr3D({ flat, tilt, labels, onChange }: {
  flat: ReactNode; tilt: () => ReactNode; labels: { group: string; flat: string; d3: string; hint: string }; onChange?: (mode: "flat" | "3d") => void;
}) {
  const [mode, setMode] = useState<"flat" | "3d">("flat");
  const set = (m: "flat" | "3d") => { setMode(m); onChange?.(m); };
  return (
    <>
      <div role="group" aria-label={labels.group} className="mb-3 flex items-center gap-2">
        <div className="inline-flex rounded-full border border-line p-0.5">
          {(["flat", "3d"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} data-view={m} onClick={() => set(m)}
              className={`h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${mode === m ? "bg-fg/[0.09] text-fg" : "text-muted hover:text-fg"}`}>
              {m === "flat" ? labels.flat : labels.d3}
            </button>
          ))}
        </div>
        {mode === "3d" ? <span className="text-[12px] text-muted">{labels.hint}</span> : null}
      </div>
      {mode === "flat" ? flat : tilt()}
    </>
  );
}

/** Server pages can't pass functions to client components: this wrapper takes the preview's data instead. */
export function FlatOr3DData({ flat, labels, tilt }: {
  flat: ReactNode; labels: { group: string; flat: string; d3: string; hint: string }; tilt: Parameters<typeof GalaxyTilt>[0];
}) {
  return <FlatOr3D flat={flat} labels={labels} tilt={() => <GalaxyTilt {...tilt} />} />;
}
