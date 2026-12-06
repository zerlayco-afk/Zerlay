import { CheckCircle2, Timer, Flame, Trophy, Sunrise, Target, CalendarCheck, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

// Focus minutes per day for the sample week (Mon..Sun)
const minutes = [50, 85, 40, 110, 65, 25, 75];
const MAX = 120;

export function ProgressSection() {
  const t = useTranslations("land.progress");
  const stats = [
    { icon: CheckCircle2, label: t("s1"), value: "38", sub: t("month"), tone: "text-z-green" },
    { icon: Timer, label: t("s2"), value: "21", sub: t("month"), tone: "text-z-pink" },
    { icon: Flame, label: t("s3"), value: t("v3"), sub: t("sub3"), tone: "text-z-orange" },
    { icon: Target, label: t("s4"), value: t("v4"), sub: t("term"), tone: "text-z-blue" },
  ];
  const week = t("days").split(",").map((d, i) => ({ d, v: minutes[i] }));
  const achievements = [
    { icon: Timer, title: t("a1"), tone: "text-z-pink bg-z-pink/10 border-z-pink/25", earned: true },
    { icon: Flame, title: t("a2"), tone: "text-z-orange bg-z-orange/10 border-z-orange/25", earned: true },
    { icon: Sunrise, title: t("a3"), tone: "text-z-blue bg-z-blue/10 border-z-blue/25", earned: true },
    { icon: Trophy, title: t("a4"), tone: "text-subtle bg-fg/[0.03] border-line-strong border-dashed", earned: false },
  ];
  const milestones = [
    { title: t("m1"), pct: 70, color: "bg-violet" },
    { title: t("m2"), pct: 45, color: "bg-z-blue" },
    { title: t("m3"), pct: 85, color: "bg-z-green" },
  ];
  const ticks = [0, 30, 60, 90, 120];
  return (
    <section id="progress" aria-labelledby="progress-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="progress-title"
          eyebrow={t("eyebrow")}
          title={t("title")}
          lead={t("lead")}
        />

        <div data-reveal className="mt-14 [perspective:1600px]">
          <div className="surface relative overflow-hidden p-4 transition-transform duration-700 sm:p-6 lg:[transform:rotateX(6deg)] lg:hover:[transform:rotateX(0deg)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[15px] font-semibold">{t("week")}</p>
                <p className="text-xs text-muted">{t("sample")}</p>
              </div>
              <span className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">{t("illustrative")}</span>
            </div>

            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map(({ icon: Icon, label, value, sub, tone }) => (
                <div key={label} className="rounded-2xl border border-line bg-ink-850 p-4">
                  <dt className="flex items-center gap-2 text-[13px] text-muted"><Icon className={`size-4 ${tone}`} aria-hidden="true" />{label}</dt>
                  <dd className="mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-[28px]">{value}</dd>
                  <dd className="text-xs text-subtle">{sub}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 grid gap-3 lg:grid-cols-12">
              {/* Weekly chart */}
              <figure className="flex flex-col rounded-2xl border border-line bg-ink-850 p-4 lg:col-span-7">
                <figcaption className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-semibold">{t("weekly")}</span>
                  <span className="text-xs text-muted">{t("perDay")}</span>
                </figcaption>
                <div className="relative my-auto grid grid-cols-[28px_1fr] gap-2">
                  <div className="relative h-48" aria-hidden="true">
                    {ticks.map((t) => (
                      <span key={t} className="absolute right-0 font-mono text-[10px] text-subtle" style={{ bottom: `${(t / MAX) * 100}%`, transform: "translateY(50%)" }}>{t}</span>
                    ))}
                  </div>
                  <div className="relative h-48">
                    {ticks.map((t) => (
                      <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-fg/[0.05]" style={{ bottom: `${(t / MAX) * 100}%` }} />
                    ))}
                    <ul className="relative flex h-full items-end gap-2 sm:gap-3">
                      {week.map(({ d, v }) => (
                        <li key={d} className="group relative flex h-full flex-1 items-end">
                          <span className="sr-only">{t("barSr", { day: d, v })}</span>
                          <span aria-hidden="true"
                            className={`w-full rounded-t-lg transition-all duration-300 ${v === 110 ? "bg-gradient-to-t from-violet-deep to-violet-2" : "bg-violet/30 group-hover:bg-violet/50"}`}
                            style={{ height: `${(v / MAX) * 100}%` }} />
                          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-full rounded-md bg-fg px-1.5 py-0.5 font-mono text-[10px] text-ink-950 opacity-0 transition group-hover:opacity-100" style={{ bottom: `${(v / MAX) * 100}%` }}>{v}m</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <span />
                  <div className="flex gap-2 sm:gap-3" aria-hidden="true">
                    {week.map(({ d }) => <span key={d} className="flex-1 text-center font-mono text-[10.5px] text-subtle">{d}</span>)}
                  </div>
                </div>
              </figure>

              <div className="grid gap-3 lg:col-span-5">
                {/* Achievements */}
                <section className="rounded-2xl border border-line bg-ink-850 p-4">
                  <h3 className="mb-3 text-sm font-semibold">{t("ach")}</h3>
                  <ul className="grid grid-cols-2 gap-2">
                    {achievements.map(({ icon: Icon, title, tone, earned }) => (
                      <li key={title} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${tone}`}>
                        {earned ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : <Lock className="size-4 shrink-0" aria-hidden="true" />}
                        <span className={`text-[12.5px] ${earned ? "text-fg" : "text-subtle"}`}>{title}</span>
                        <span className="sr-only">{earned ? t("earned") : t("locked")}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Milestones */}
                <section className="rounded-2xl border border-line bg-ink-850 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><CalendarCheck className="size-4 text-violet-3" aria-hidden="true" />{t("milestones")}</h3>
                  <ul className="space-y-3">
                    {milestones.map((m) => (
                      <li key={m.title}>
                        <div className="flex justify-between gap-3 text-[12.5px]"><span className="text-fg-2">{m.title}</span><span className="font-mono tabular-nums text-muted">{m.pct}%</span></div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fg/[0.07]"><div className={`h-full rounded-full ${m.color}`} style={{ width: `${m.pct}%` }} /></div>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
