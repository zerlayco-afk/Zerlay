import type { GalaxyLevel, GalaxyObject } from "@/lib/game/galaxy";

/**
 * Small illustrated SVG for each object, used by the 2D view (low quality, reduced motion, no WebGL)
 * and the list. Dormant objects are grey and dusty; restored ones use their palette; upgrades add rings.
 */
export function GalaxyArt({ obj, level, size = 72 }: { obj: GalaxyObject; level: GalaxyLevel; size?: number }) {
  const alive = level >= 1;
  const [base, accent, atmo] = alive ? obj.palette : ["#8a8682", "#5f5c59", "#a7a39e"];
  const gid = `g-${obj.id}-${level}`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id={`${gid}-b`} cx="35%" cy="32%" r="75%">
          <stop offset="0%" stopColor={atmo} />
          <stop offset="45%" stopColor={base} />
          <stop offset="100%" stopColor={accent} />
        </radialGradient>
        <radialGradient id={`${gid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor={atmo} stopOpacity={alive ? 0.55 : 0} />
          <stop offset="100%" stopColor={atmo} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" rx="22" fill="#0b0a10" />
      {[[14, 18], [82, 22], [70, 84], [22, 76], [50, 10], [90, 60]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 0.9 : 1.3} fill="#fff" opacity={0.5} />
      ))}
      {obj.kind === "planet" || obj.kind === "moon" ? (
        <>
          <circle cx="50" cy="50" r={obj.kind === "moon" ? 30 : 40} fill={`url(#${gid}-glow)`} />
          {level >= 2 ? <ellipse cx="50" cy="52" rx="42" ry="11" fill="none" stroke={atmo} strokeOpacity="0.7" strokeWidth="3" transform="rotate(-14 50 52)" /> : null}
          <circle cx="50" cy="50" r={obj.kind === "moon" ? 18 : 26} fill={`url(#${gid}-b)`} />
          <Facets id={gid} r={obj.kind === "moon" ? 18 : 26} />
          {!alive ? (
            <g fill="#000" opacity="0.22">
              <circle cx="42" cy="44" r="5" /><circle cx="58" cy="58" r="3.5" /><circle cx="56" cy="40" r="2.5" />
            </g>
          ) : obj.kind === "planet" ? (
            <path d="M28 54 q22 -8 44 0" stroke={atmo} strokeOpacity="0.5" strokeWidth="2.5" fill="none" />
          ) : null}
          {level >= 2 ? <path d="M8 52 a42 11 -14 0 0 84 0" transform="rotate(-14 50 52)" fill="none" stroke={atmo} strokeOpacity="0.9" strokeWidth="3" /> : null}
        </>
      ) : obj.kind === "beacon" ? (
        <>
          <circle cx="50" cy="50" r="34" fill={`url(#${gid}-glow)`} />
          <path d="M50 26 L60 50 L50 74 L40 50 Z" fill={`url(#${gid}-b)`} />
          {level >= 2 ? <circle cx="50" cy="50" r="30" fill="none" stroke={atmo} strokeOpacity="0.6" strokeWidth="1.5" strokeDasharray="3 4" /> : null}
        </>
      ) : obj.kind === "satellite" ? (
        <>
          <circle cx="50" cy="50" r="30" fill={`url(#${gid}-glow)`} />
          <rect x="16" y="44" width={level >= 2 ? 26 : 22} height="12" rx="2" fill={alive ? "#2b3f5c" : "#4a4846"} stroke={accent} strokeOpacity="0.6" />
          <rect x={level >= 2 ? 58 : 62} y="44" width={level >= 2 ? 26 : 22} height="12" rx="2" fill={alive ? "#2b3f5c" : "#4a4846"} stroke={accent} strokeOpacity="0.6" />
          <rect x="42" y="40" width="16" height="20" rx="3" fill={`url(#${gid}-b)`} />
          {alive ? <circle cx="50" cy="36" r="2.5" fill={accent} /> : null}
        </>
      ) : obj.kind === "station" || obj.kind === "module" ? (
        <>
          <circle cx="50" cy="50" r="36" fill={`url(#${gid}-glow)`} />
          <ellipse cx="50" cy="50" rx={obj.kind === "module" ? 20 : 30} ry={obj.kind === "module" ? 8 : 12} fill="none" stroke={`url(#${gid}-b)`} strokeWidth={obj.kind === "module" ? 6 : 5} />
          {obj.kind === "station" ? <rect x="46" y="34" width="8" height="32" rx="3" fill={`url(#${gid}-b)`} /> : null}
          {alive ? [0, 1, 2, 3].map((i) => <circle key={i} cx={30 + i * 13} cy={obj.kind === "module" ? 50 : 49} r="1.5" fill="#ffd9a0" />) : null}
          {level >= 2 && obj.kind === "station" ? <><rect x="24" y="22" width="52" height="5" rx="1" fill="#3a5a8a" /><rect x="24" y="73" width="52" height="5" rx="1" fill="#3a5a8a" /></> : null}
        </>
      ) : (
        <>
          {Array.from({ length: alive ? 9 : 22 }, (_, i) => {
            const a = (i / (alive ? 9 : 22)) * Math.PI * 2;
            const r = 30 + ((i * 37) % 9) - 4;
            return <circle key={i} cx={50 + Math.cos(a) * r} cy={50 + Math.sin(a) * r * 0.45} r={1.5 + ((i * 13) % 4)} fill={alive && i % 3 === 0 ? accent : base} />;
          })}
          {alive ? <ellipse cx="50" cy="50" rx="30" ry="13.5" fill="none" stroke={atmo} strokeOpacity="0.35" strokeDasharray="2 5" /> : null}
        </>
      )}
      {!alive ? <rect width="100" height="100" rx="22" fill="#8a8178" opacity="0.12" /> : null}
    </svg>
  );
}

/** Low-poly facets laid over a round body so the 2D art matches the faceted 3D planets. */
function Facets({ id, r }: { id: string; r: number }) {
  const pts: [number, number][] = [[50, 50 - r], [50 + r * 0.7, 50 - r * 0.7], [50 + r, 50], [50 + r * 0.7, 50 + r * 0.7], [50, 50 + r], [50 - r * 0.7, 50 + r * 0.7], [50 - r, 50], [50 - r * 0.7, 50 - r * 0.7]];
  const c: [number, number] = [50 - r * 0.18, 50 - r * 0.15];
  const mid: [number, number][] = [[50 + r * 0.35, 50 - r * 0.3], [50 + r * 0.3, 50 + r * 0.38], [50 - r * 0.4, 50 + r * 0.3]];
  const tris: [number, number][][] = [
    [pts[0], pts[1], mid[0]], [pts[1], pts[2], mid[0]], [pts[2], pts[3], mid[1]], [pts[3], pts[4], mid[1]], [pts[4], pts[5], mid[2]], [pts[5], pts[6], mid[2]],
    [pts[6], pts[7], c], [pts[7], pts[0], c], [pts[0], mid[0], c], [mid[0], pts[2], mid[1]], [mid[1], pts[4], mid[2]], [mid[2], pts[6], c], [c, mid[0], mid[1]], [c, mid[1], mid[2]],
  ];
  return (
    <g clipPath={`url(#${id}-clip)`}>
      <clipPath id={`${id}-clip`}><circle cx="50" cy="50" r={r} /></clipPath>
      {tris.map((t, i) => (
        <polygon key={i} points={t.map((p) => p.join(",")).join(" ")} fill={i % 3 === 0 ? "#fff" : "#000"} opacity={i % 3 === 0 ? 0.1 : (i % 3) * 0.06} stroke="#000" strokeOpacity="0.06" strokeWidth="0.4" />
      ))}
    </g>
  );
}

export function StarArt({ phase, size = 72 }: { phase: "dim" | "amber" | "warm" | "gold"; size?: number }) {
  const c = { dim: ["#9a9a9f", "#5f5f66"], amber: ["#ffc07a", "#e2721f"], warm: ["#ffd38f", "#f0902f"], gold: ["#fff0b8", "#f5b43c"] }[phase];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id={`star-${phase}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="35%" stopColor={c[0]} />
          <stop offset="70%" stopColor={c[1]} stopOpacity={phase === "dim" ? 0.4 : 0.6} />
          <stop offset="100%" stopColor={c[1]} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" rx="22" fill="#0b0a10" />
      <circle cx="50" cy="50" r={phase === "dim" ? 30 : phase === "gold" ? 46 : 40} fill={`url(#star-${phase})`} />
    </svg>
  );
}
