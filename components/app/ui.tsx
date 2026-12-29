"use client";

import Link from "next/link";
import { forwardRef, useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Loader2, X } from "lucide-react";

/* ------------------------------------------------------------------ Button */
const variants = {
  primary: "bg-gradient-to-b from-violet-2 to-violet text-on-accent shadow-[0_8px_24px_-10px_var(--color-violet)] hover:brightness-110 disabled:bg-none disabled:bg-fg/[0.08] disabled:text-muted disabled:shadow-none disabled:hover:brightness-100",
  secondary: "border border-line-strong bg-fg/[0.03] text-fg hover:bg-fg/[0.07]",
  ghost: "text-fg-2 hover:bg-fg/[0.06] hover:text-fg",
  danger: "border border-z-pink/40 bg-z-pink/10 text-z-pink hover:bg-z-pink/15",
  light: "bg-fg text-ink-950 hover:opacity-90",
} as const;
const sizes = { sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg", md: "h-10 px-4 text-sm gap-2 rounded-xl", lg: "h-12 px-6 text-[15px] gap-2 rounded-xl" } as const;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: keyof typeof sizes; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, disabled, className = "", children, type = "button", ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={`inline-flex shrink-0 items-center justify-center font-medium transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});

export function ButtonLink({ href, variant = "primary", size = "md", className = "", children }: { href: string; variant?: keyof typeof variants; size?: keyof typeof sizes; className?: string; children: ReactNode }) {
  return <Link href={href} className={`inline-flex shrink-0 items-center justify-center font-medium transition-all duration-150 ${variants[variant]} ${sizes[size]} ${className}`}>{children}</Link>;
}

/* ------------------------------------------------------------------ Form fields */
const SELECT_CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%238b8da1' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E")`;
const fieldCls = "w-full rounded-xl border border-line-strong bg-ink-850 px-3.5 text-[14px] text-fg placeholder:text-subtle transition focus:border-violet/60 focus:outline-none focus:ring-4 focus:ring-violet/15 disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className = "", ...p }, ref) {
  return <input ref={ref} className={`h-10 ${fieldCls} ${className}`} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className = "", ...p }, ref) {
  return <textarea ref={ref} className={`min-h-[90px] resize-none py-2.5 ${fieldCls} ${className}`} {...p} />;
});
export function Select({ className = "", children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`h-10 appearance-none bg-[length:14px_14px] bg-[right_12px_center] bg-no-repeat ${fieldCls} pr-9 ${className}`} {...p} style={{ backgroundImage: SELECT_CHEVRON, ...p.style }}>{children}</select>;
}
export function Field({ label, htmlFor, hint, error, children, className = "" }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-fg-2">{label}</label>
      {children}
      {error ? <p role="alert" className="mt-1.5 text-[12.5px] text-z-pink">{error}</p> : hint ? <p className="mt-1.5 text-[12.5px] text-subtle">{hint}</p> : null}
    </div>
  );
}
export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <span>
        <span className="block text-[14px] font-medium text-fg">{label}</span>
        {description ? <span className="mt-0.5 block text-[13px] text-muted">{description}</span> : null}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-violet" : "bg-fg/15"}`}>
        <span aria-hidden="true" className={`absolute left-0 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </label>
  );
}

/* ------------------------------------------------------------------ Layout */
export function Card({ children, className = "", as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "li"; id?: string; "aria-labelledby"?: string }) {
  return <As className={`rounded-3xl border border-line/70 bg-ink-900 shadow-[var(--card-shadow)] ${className} [&>header:last-child]:mb-0`} {...rest}>{children}</As>;
}
export function CardHeader({ title, action, subtitle, id }: { title: ReactNode; action?: ReactNode; subtitle?: ReactNode; id?: string }) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1 basis-56">
        <h2 id={id} className="text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="-mt-1 flex shrink-0 items-center [&>a]:inline-flex [&>a]:min-h-8 [&>a]:items-center">{action}</div> : null}
    </header>
  );
}
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">{title}</h1>
        {subtitle ? <p className="mt-1 text-[14px] text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-violet/10 text-violet-3">{icon}</span>
      <p className="mt-4 font-medium text-fg">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-[13.5px] text-muted">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

const pillTones = {
  violet: "text-violet-3 bg-violet/12", green: "text-z-green bg-z-green/12", pink: "text-z-pink bg-z-pink/12",
  orange: "text-z-orange bg-z-orange/12", blue: "text-z-blue bg-z-blue/12", neutral: "text-fg-2 bg-fg/[0.07]", gold: "text-yellow-500 bg-yellow-400/15",
} as const;
export type PillTone = keyof typeof pillTones;
export function Pill({ tone = "neutral", children, className = "" }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${pillTones[tone]} ${className}`}>{children}</span>;
}

export function ProgressBar({ value, className = "", tone = "violet", label }: { value: number; className?: string; tone?: "violet" | "green" | "orange"; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const bg = tone === "green" ? "bg-z-green" : tone === "orange" ? "bg-z-orange" : "bg-gradient-to-r from-violet-deep to-violet-2";
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-fg/[0.08] ${className}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={`h-full rounded-full ${bg} transition-[width] duration-700 ease-out`} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Ring({ value, size = 72, stroke = 8, color = "var(--color-z-green)", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line-strong)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - v)} style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Modal */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto w-[calc(100vw-24px)] ${wide ? "max-w-2xl" : "max-w-lg"} max-h-[88dvh] overflow-hidden rounded-2xl border border-line-strong bg-ink-900 p-0 text-fg shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm open:animate-[pop-in_.25s_ease-out]`}>
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[16px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-fg/[0.06] hover:text-fg"><X className="size-4" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{open ? children : null}</div>
      </div>
    </dialog>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function Alert({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warning"; children: ReactNode }) {
  const t = tone === "error" ? "border-z-pink/30 bg-z-pink/[0.07] text-fg-2" : tone === "success" ? "border-z-green/30 bg-z-green/[0.07] text-fg-2" : tone === "warning" ? "border-z-orange/30 bg-z-orange/[0.07] text-fg-2" : "border-violet/30 bg-violet/[0.07] text-fg-2";
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-[13.5px] ${t}`}>{children}</div>;
}
