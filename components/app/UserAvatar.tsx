import { Icon } from "./Icon";

type Preview = Record<string, unknown> | undefined;

/** Avatar with optional store avatar + frame. Pure component (server or client). */
const PALETTE = [["#a78bfa", "#6d28d9"], ["#fb923c", "#db2777"], ["#4ade80", "#0f766e"], ["#60a5fa", "#4338ca"], ["#f472b6", "#9d174d"], ["#facc15", "#c2410c"], ["#22d3ee", "#0e7490"], ["#f87171", "#991b1b"], ["#a3e635", "#3f6212"], ["#c084fc", "#86198f"]];
/** A stable colour per name, so people are easy to tell apart without a custom avatar. */
function initialsGradient(name: string) {
  let h = 2166136261;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const [a, b] = PALETTE[h % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export function UserAvatar({ name, avatar, frame, size = 36, className = "" }: { name: string; avatar?: Preview; frame?: Preview; size?: number; className?: string }) {
  const initials = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";
  const ring = frame?.ring as string | undefined;
  const inner = (
    <span className="grid size-full place-items-center overflow-hidden rounded-full text-white"
      style={{ background: avatar ? `linear-gradient(135deg, ${avatar.from as string}, ${avatar.to as string})` : initialsGradient(name), fontSize: size * 0.38 }}>
      {avatar?.icon ? <Icon name={avatar.icon as string} className="size-[55%]" /> : <span className="font-semibold">{initials}</span>}
    </span>
  );
  if (!ring) return <span className={`inline-block shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden="true">{inner}</span>;
  return (
    <span className={`inline-block shrink-0 rounded-full p-[2.5px] ${frame?.animated ? "animate-[spin-slow_6s_linear_infinite]" : ""} ${className}`}
      style={{ width: size, height: size, background: ring }} aria-hidden="true">
      <span className={`block size-full rounded-full bg-ink-900 p-[2px] ${frame?.animated ? "animate-[spin-slow_6s_linear_infinite_reverse]" : ""}`}>{inner}</span>
    </span>
  );
}

const tierStyles: Record<string, string> = {
  silver: "bg-slate-300/15 text-slate-300 border-slate-300/30",
  gold: "bg-yellow-400/15 text-yellow-500 border-yellow-400/30",
  diamond: "bg-cyan-300/15 text-cyan-300 border-cyan-300/30",
};
export function TierBadge({ tier }: { tier: string }) {
  if (tier === "free") return null;
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider ${tierStyles[tier]}`}>{tier}</span>;
}
