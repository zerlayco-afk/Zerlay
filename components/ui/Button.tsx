import type { ReactNode } from "react";
import { ScrollLink } from "./ScrollLink";

const variants = {
  primary:
    "bg-gradient-to-b from-violet-2 to-violet text-on-accent shadow-[0_10px_30px_-12px_color-mix(in_srgb,var(--color-violet)_70%,transparent),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110",
  light: "bg-fg text-ink-950 hover:bg-fg/90",
  ghost: "border border-line-strong bg-fg/[0.03] text-fg hover:border-fg/25 hover:bg-fg/[0.06]",
} as const;

type Props = {
  /** Section id to scroll to */
  to: string;
  children: ReactNode;
  variant?: keyof typeof variants;
  size?: "md" | "sm";
  className?: string;
};

export function buttonClass(variant: keyof typeof variants = "primary", size: "md" | "sm" = "md", className = "") {
  return `inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 hover:-translate-y-px ${
    size === "md" ? "h-12 px-6 text-[15px]" : "h-9 px-4 text-sm"
  } ${variants[variant]} ${className}`;
}

export function ButtonLink({ to, children, variant = "primary", size = "md", className = "" }: Props) {
  return (
    <ScrollLink to={to} className={buttonClass(variant, size, className)}>
      {children}
    </ScrollLink>
  );
}
