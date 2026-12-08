import type { ItemKind, ItemVisual } from "@/lib/game/galaxy-items";

/**
 * Procedural art for a shop object, drawn from its `visual` parameters (no images). Animations are CSS and
 * only run with motion allowed (motion-safe). `px` is the box size.
 */
export function ItemArt({ kind, visual: v, px = 64, id, still = false, fill = false }: { kind: ItemKind; visual: ItemVisual; px?: number; id: string; still?: boolean; fill?: boolean }) {
  const g = `ia-${id}`;
  const r = 14 + v.size * 7; // body radius in a 100x100 box
  const glow = v.glow ?? 0;
  const anim = still ? "" :
    v.anim === "spin" ? "motion-safe:animate-[spin_24s_linear_infinite]" :
    v.anim === "pulse" ? "motion-safe:animate-[pulse_3s_ease-in-out_infinite]" :
    v.anim === "twinkle" ? "motion-safe:animate-[pulse_2.2s_ease-in-out_infinite]" :
    v.anim === "orbit" ? "motion-safe:animate-[spin_14s_linear_infinite]" :
    v.anim === "drift" ? "motion-safe:animate-[bounce_6s_ease-in-out_infinite]" : "";
  return (
    <svg viewBox="0 0 100 100" width={fill ? "100%" : px} height={fill ? "100%" : px} aria-hidden="true" className="block overflow-visible">
      <defs>
        <radialGradient id={`${g}-b`} cx="35%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#fff" stopOpacity={kind === "star" ? 0.95 : 0.35} />
          <stop offset="25%" stopColor={v.c1} />
          <stop offset="100%" stopColor={v.c2} />
        </radialGradient>
        <radialGradient id={`${g}-g`}>
          <stop offset="0%" stopColor={v.c1} stopOpacity={0.55 * glow + 0.05} />
          <stop offset="100%" stopColor={v.c1} stopOpacity="0" />
        </radialGradient>
        <filter id={`${g}-blur`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      {glow > 0 ? <circle cx="50" cy="50" r={Math.min(50, r * 2)} fill={`url(#${g}-g)`} /> : null}
      <g className={anim} style={{ transformOrigin: "50px 50px", transformBox: "view-box" }}>
        {kind === "star" ? (
          <>
            <path d={`M50 ${50 - r * 1.9} L${50 + r * 0.25} 50 L50 ${50 + r * 1.9} L${50 - r * 0.25} 50Z M${50 - r * 1.9} 50 L50 ${50 - r * 0.25} L${50 + r * 1.9} 50 L50 ${50 + r * 0.25}Z`} fill={v.c1} opacity="0.55" />
            <circle cx="50" cy="50" r={r} fill={`url(#${g}-b)`} />
            {v.anim === "orbit" ? <circle cx={50 + r * 1.7} cy={50 - r * 0.6} r={r * 0.45} fill={v.c2} /> : null}
          </>
        ) : kind === "planet" ? (
          <>
            {v.rings ? <ellipse cx="50" cy="50" rx={r * 1.75} ry={r * 0.45} fill="none" stroke={v.c1} strokeOpacity="0.5" strokeWidth="3" transform="rotate(-18 50 50)" /> : null}
            <circle cx="50" cy="50" r={r} fill={`url(#${g}-b)`} />
            <path d={`M${50 - r} 50 Q50 ${50 - r * 0.35} ${50 + r} 50`} stroke={v.c2} strokeOpacity="0.35" strokeWidth="2.5" fill="none" />
            {v.rings ? <path d={`M${50 - r * 1.66} ${50 + r * 0.53} A${r * 1.75} ${r * 0.45} -18 0 0 ${50 + r * 1.66} ${50 - r * 0.53}`} fill="none" stroke={v.c1} strokeOpacity="0.85" strokeWidth="3" /> : null}
          </>
        ) : kind === "moon" ? (
          <>
            <circle cx="50" cy="50" r={r} fill={`url(#${g}-b)`} />
            <circle cx={50 - r * 0.3} cy={50 - r * 0.2} r={r * 0.22} fill={v.c2} opacity="0.5" />
            <circle cx={50 + r * 0.35} cy={50 + r * 0.3} r={r * 0.15} fill={v.c2} opacity="0.45" />
          </>
        ) : kind === "nebula" ? (
          <g filter={`url(#${g}-blur)`}>
            <ellipse cx="42" cy="46" rx={r * 1.3} ry={r * 0.8} fill={v.c1} opacity="0.7" />
            <ellipse cx="60" cy="56" rx={r * 1.1} ry={r * 0.7} fill={v.c2} opacity="0.8" />
            <ellipse cx="50" cy="40" rx={r * 0.7} ry={r * 0.5} fill="#fff" opacity="0.25" />
          </g>
        ) : kind === "comet" ? (
          <>
            <path d={`M${50 + r * 0.5} ${50 - r * 0.5} L${12} ${88} L${50 - r * 0.5} ${50 + r * 0.5}Z`} fill={v.c2} opacity="0.35" />
            <path d={`M${50 + r * 0.3} ${50 - r * 0.3} L${22} ${78} L${50 - r * 0.3} ${50 + r * 0.3}Z`} fill={v.c1} opacity="0.5" />
            <circle cx="52" cy="48" r={r * 0.55} fill={`url(#${g}-b)`} />
          </>
        ) : kind === "ring" ? (
          <>
            <ellipse cx="50" cy="50" rx={r * 1.6} ry={r * 0.6} fill="none" stroke={v.c1} strokeWidth="5" />
            <ellipse cx="50" cy="50" rx={r * 1.25} ry={r * 0.42} fill="none" stroke={v.c2} strokeWidth="2" opacity="0.8" />
          </>
        ) : kind === "effect" ? (
          <>
            {[[30, 30, 2.5], [62, 24, 1.8], [74, 52, 2.8], [40, 66, 2], [54, 46, 3.2], [24, 54, 1.6], [68, 74, 2.2]].map(([x, y, s], i) => (
              <circle key={i} cx={x} cy={y} r={s * v.size} fill={i % 2 ? v.c2 : v.c1} opacity={0.6 + (i % 3) * 0.13} />
            ))}
          </>
        ) : (
          <>
            <path d={`M50 ${50 - r} L${50 + r * 0.8} 50 L50 ${50 + r} L${50 - r * 0.8} 50Z`} fill={`url(#${g}-b)`} />
            <circle cx="50" cy="50" r={r * 0.28} fill="#fff" opacity="0.6" />
          </>
        )}
      </g>
    </svg>
  );
}
