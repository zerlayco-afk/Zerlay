import Link from "next/link";
import { useTranslations } from "next-intl";
import { Lightbulb } from "lucide-react";
import { minutesToClock, type Pattern } from "@/lib/coach/patterns";

/** Patterns from the user's own tasks and focus history, with one concrete next step each. Shown with or without AI. */
export function CoachPatterns({ patterns }: { patterns: Pattern[] }) {
  const t = useTranslations("coach.patterns");
  if (!patterns.length) return null;
  return (
    <details className="group mb-3 shrink-0 rounded-xl border border-line bg-ink-900 px-4 py-2.5" data-testid="patterns">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13.5px] font-medium text-fg"><Lightbulb className="size-4 text-z-orange" aria-hidden="true" />{t("title", { n: patterns.length })}<span className="ml-auto text-[12px] text-muted group-open:hidden">{t("show")}</span></summary>
      <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto pb-3 text-[13.5px] text-fg-2 [mask-image:linear-gradient(to_bottom,black_85%,transparent)]">
        {patterns.map((p) => (
          <li key={p.kind} data-pattern={p.kind} className="flex flex-wrap items-baseline gap-x-2">
            <span>
              {p.kind === "postponed" ? t("postponed", { title: p.title, n: p.times })
                : p.kind === "late_start" ? t("lateStart", { usual: minutesToClock(p.usual), planned: minutesToClock(p.planned) })
                : p.kind === "overload" ? t("overload", { title: p.title, n: p.minutes })
                : t("recovery", { n: p.overdue.length, first: p.first })}
            </span>
            {p.kind !== "late_start" ? <Link href="/app/tasks" className="text-[12.5px] text-violet-3 underline">{t("open")}</Link> : <Link href="/app/focus" className="text-[12.5px] text-violet-3 underline">{t("warmup")}</Link>}
          </li>
        ))}
      </ul>
    </details>
  );
}
