import Link from "next/link";
import { CheckCircle2, Flame, Timer, Trophy, Zap } from "lucide-react";
import { Ring } from "@/components/app/ui";

type Item = { id: string; href: string; icon: "tasks" | "focus" | "streak" | "level"; label: string; value: string; sub: string; ratio: number };
const ICONS = { tasks: CheckCircle2, focus: Timer, streak: Flame, level: Trophy } as const;

/**
 * "Today's progress": four soft cards in a 2×2 grid, each with a ring, its real number and where it leads.
 * Cards alternate white and pale sage, like a calm dashboard. All numbers come from the server.
 */
export function TodayProgress({ items, title, xp, xpLabel }: { items: Item[]; title: string; xp: string; xpLabel: string }) {
  return (
    <section aria-labelledby="w-progress" data-testid="today-progress">
      <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1">
        <h2 id="w-progress" className="text-[15px] font-semibold tracking-tight">{title}</h2>
        <Link href="/app/xp" className="-my-3 inline-flex min-h-11 items-center gap-1 px-1 text-[12.5px] tabular-nums text-muted hover:text-fg" data-testid="progress-xp">
          <Zap className="size-3.5 text-violet-3" aria-hidden="true" />{xp} <span className="sr-only">{xpLabel}</span>
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {items.map((it, i) => {
          const I = ICONS[it.icon];
          const soft = i === 1 || i === 2;
          return (
            <li key={it.id}>
              <Link href={it.href} data-testid={`prog-${it.id}`}
                className={`group flex h-full flex-col gap-3 rounded-3xl p-4 shadow-[var(--card-shadow)] transition hover:-translate-y-0.5 ${soft ? "bg-ink-800" : "border border-line/70 bg-ink-900"}`}>
                <div className="flex items-center justify-between gap-2">
                  <Ring value={it.ratio} size={52} stroke={6} color="var(--color-violet-2)">
                    <I className="size-[18px] text-violet-3" aria-hidden="true" />
                  </Ring>
                  <span className="text-right text-[20px] font-semibold leading-none tracking-tight tabular-nums">{it.value}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">{it.label}</p>
                  <p className="truncate text-[12px] text-muted">{it.sub}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
