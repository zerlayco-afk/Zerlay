import { CheckCircle2, Timer, Flame, Trophy, Sunrise, Target, CalendarCheck, Lock } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

const stats = [
  { icon: CheckCircle2, label: "Tasks completed", value: "38", sub: "this month", tone: "text-z-green" },
  { icon: Timer, label: "Focus sessions", value: "21", sub: "this month", tone: "text-z-pink" },
  { icon: Flame, label: "Current streak", value: "6 days", sub: "best: 11 days", tone: "text-z-orange" },
  { icon: Target, label: "Goals on track", value: "3 of 4", sub: "this term", tone: "text-z-blue" },
];

// Focus minutes per day for the sample week
const week = [
  { d: "Mon", v: 50 }, { d: "Tue", v: 85 }, { d: "Wed", v: 40 }, { d: "Thu", v: 110 },
  { d: "Fri", v: 65 }, { d: "Sat", v: 25 }, { d: "Sun", v: 75 },
];
const MAX = 120;

const achievements = [
  { icon: Timer, title: "First focus session", tone: "text-z-pink bg-z-pink/10 border-z-pink/25", earned: true },
  { icon: Flame, title: "5-day streak", tone: "text-z-orange bg-z-orange/10 border-z-orange/25", earned: true },
  { icon: Sunrise, title: "Early start", tone: "text-z-blue bg-z-blue/10 border-z-blue/25", earned: true },
  { icon: Trophy, title: "50 tasks done", tone: "text-subtle bg-white/[0.03] border-line-strong border-dashed", earned: false },
];

const milestones = [
  { title: "Finish the coursework project", pct: 70, color: "bg-violet" },
  { title: "Revise for mid-term exams", pct: 45, color: "bg-z-blue" },
  { title: "Read 10 minutes every day", pct: 85, color: "bg-z-green" },
];

export function ProgressSection() {
  const ticks = [0, 30, 60, 90, 120];
  return (
    <section id="progress" aria-labelledby="progress-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="progress-title"
          eyebrow="Progress & motivation"
          title="Progress over perfection."
          lead="Small wins add up. ZERLAY makes your progress visible, so consistency feels rewarding instead of exhausting."
        />

        <div data-reveal className="mt-14 [perspective:1600px]">
          <div className="surface relative overflow-hidden p-4 transition-transform duration-700 sm:p-6 lg:[transform:rotateX(6deg)] lg:hover:[transform:rotateX(0deg)]">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[15px] font-semibold">Your week</p>
                <p className="text-xs text-muted">Sample account</p>
              </div>
              <span className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-muted">Illustrative sample data</span>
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
                  <span className="text-sm font-semibold">Weekly focus</span>
                  <span className="text-xs text-muted">minutes per day · 7 h 30 m total</span>
                </figcaption>
                <div className="relative my-auto grid grid-cols-[28px_1fr] gap-2">
                  <div className="relative h-48" aria-hidden="true">
                    {ticks.map((t) => (
                      <span key={t} className="absolute right-0 font-mono text-[10px] text-subtle" style={{ bottom: `${(t / MAX) * 100}%`, transform: "translateY(50%)" }}>{t}</span>
                    ))}
                  </div>
                  <div className="relative h-48">
                    {ticks.map((t) => (
                      <span key={t} aria-hidden="true" className="absolute inset-x-0 h-px bg-white/[0.05]" style={{ bottom: `${(t / MAX) * 100}%` }} />
                    ))}
                    <ul className="relative flex h-full items-end gap-2 sm:gap-3">
                      {week.map(({ d, v }) => (
                        <li key={d} className="group relative flex h-full flex-1 items-end">
                          <span className="sr-only">{d}: {v} minutes</span>
                          <span aria-hidden="true"
                            className={`w-full rounded-t-lg transition-all duration-300 ${v === 110 ? "bg-gradient-to-t from-violet-deep to-violet-2" : "bg-violet/30 group-hover:bg-violet/50"}`}
                            style={{ height: `${(v / MAX) * 100}%` }} />
                          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-full rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-950 opacity-0 transition group-hover:opacity-100" style={{ bottom: `${(v / MAX) * 100}%` }}>{v}m</span>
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
                  <h3 className="mb-3 text-sm font-semibold">Achievements</h3>
                  <ul className="grid grid-cols-2 gap-2">
                    {achievements.map(({ icon: Icon, title, tone, earned }) => (
                      <li key={title} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${tone}`}>
                        {earned ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : <Lock className="size-4 shrink-0" aria-hidden="true" />}
                        <span className={`text-[12.5px] ${earned ? "text-fg" : "text-subtle"}`}>{title}</span>
                        <span className="sr-only">{earned ? "(earned)" : "(locked)"}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Milestones */}
                <section className="rounded-2xl border border-line bg-ink-850 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><CalendarCheck className="size-4 text-violet-3" aria-hidden="true" />Personal milestones</h3>
                  <ul className="space-y-3">
                    {milestones.map((m) => (
                      <li key={m.title}>
                        <div className="flex justify-between gap-3 text-[12.5px]"><span className="text-fg-2">{m.title}</span><span className="font-mono tabular-nums text-muted">{m.pct}%</span></div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className={`h-full rounded-full ${m.color}`} style={{ width: `${m.pct}%` }} /></div>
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
