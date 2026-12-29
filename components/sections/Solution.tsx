import { FolderKanban, Split, CalendarRange, Target, LineChart, ArrowDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

const points = [
  { icon: FolderKanban, key: "p1" },
  { icon: Split, key: "p2" },
  { icon: CalendarRange, key: "p3" },
  { icon: Target, key: "p4" },
  { icon: LineChart, key: "p5" },
] as const;

const steps = [
  { key: "s1", m: 25, c: "bg-z-blue" },
  { key: "s2", m: 15, c: "bg-violet-2" },
  { key: "s3", m: 30, c: "bg-z-pink" },
  { key: "s4", m: 40, c: "bg-z-orange" },
] as const;

export function Solution() {
  const t = useTranslations("land.solution");
  return (
    <section id="solution" aria-labelledby="solution-title" className="relative py-24 sm:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 h-[500px] bg-[radial-gradient(50%_50%_at_70%_50%,rgba(159,178,211,0.12),transparent)]" />
      <Container className="relative">
        <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHeading
              id="solution-title"
              align="left"
              eyebrow={t("eyebrow")}
              title={t("title")}
              lead={t("lead")}
            />
            <ul className="mt-10 space-y-5">
              {points.map(({ icon: Icon, key }, i) => (
                <li key={key} data-reveal style={{ ["--d" as string]: i }} className="flex gap-4">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-violet/25 bg-violet/10 text-violet-3">
                    <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-medium text-fg">{t(`${key}.t`)}</h3>
                    <p className="mt-0.5 text-[15px] text-muted"><span className="[text-wrap:pretty]">{t(`${key}.b`)}</span></p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Visual: intention -> steps */}
          <div className="relative [perspective:1400px]" data-reveal>
            <div className="relative transition-transform duration-700 lg:[transform:rotateY(-10deg)_rotateX(4deg)] lg:hover:[transform:rotateY(-4deg)_rotateX(2deg)]">
              <div className="surface relative p-5 sm:p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-subtle">{t("intention")}</p>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line-strong bg-ink-800 px-4 py-3.5">
                  <span className="text-[15px] font-medium">{t("essay")}</span>
                  <span className="shrink-0 rounded-full bg-z-pink/10 px-2.5 py-0.5 text-[11px] font-medium text-z-pink">{t("due")}</span>
                </div>

                <div className="my-4 flex items-center gap-3 text-xs text-violet-3">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-violet/40" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/30 bg-violet/10 px-3 py-1">
                    <ArrowDown className="size-3.5" aria-hidden="true" /> {t("broken")}
                  </span>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-violet/40" />
                </div>

                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-subtle">{t("action")}</p>
                <ol className="mt-3 space-y-2">
                  {steps.map((s, i) => (
                    <li key={s.key} data-reveal style={{ ["--d" as string]: i + 2 }}
                      className="flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-3.5 py-3 [transform:translateZ(20px)]">
                      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-fg/[0.06] font-mono text-[11px] text-fg-2">{i + 1}</span>
                      <span className="min-w-0 flex-1 text-[14px]">{t(s.key)}</span>
                      <span className={`size-1.5 shrink-0 rounded-full ${s.c}`} aria-hidden="true" />
                      <span className="w-14 shrink-0 text-right font-mono text-xs tabular-nums text-muted">{t("min", { m: s.m })}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-[13px] text-muted">
                  {t.rich("first", { b: (c) => <span className="text-fg">{c}</span> })}
                </p>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
