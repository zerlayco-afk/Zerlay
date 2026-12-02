import type { ReactNode } from "react";

const tones = {
  violet: "text-violet-3 bg-violet/12 border-violet/25",
  green: "text-z-green bg-z-green/10 border-z-green/25",
  blue: "text-z-blue bg-z-blue/10 border-z-blue/25",
  orange: "text-z-orange bg-z-orange/10 border-z-orange/25",
  pink: "text-z-pink bg-z-pink/10 border-z-pink/25",
  neutral: "text-fg-2 bg-white/5 border-line-strong",
} as const;

export function Badge({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: keyof typeof tones; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}
