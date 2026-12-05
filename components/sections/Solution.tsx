import { FolderKanban, Split, CalendarRange, Target, LineChart, ArrowDown } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

const points = [
  { icon: FolderKanban, title: "Organise your responsibilities", body: "Classes, assignments and personal tasks in one clear place." },
  { icon: Split, title: "Break large tasks into smaller steps", body: "Vague projects become concrete actions you can finish in one sitting." },
  { icon: CalendarRange, title: "Create realistic plans", body: "Plans built around your deadlines, priorities and the time you actually have." },
  { icon: Target, title: "Stay focused", body: "Structured focus sessions with breaks, one task at a time." },
  { icon: LineChart, title: "Understand your progress", body: "See what you finished and how your consistency builds over time." },
];

const steps = [
  { t: "Find 3 sources and save key quotes", m: 25, c: "bg-z-blue" },
  { t: "Write a one-paragraph outline", m: 15, c: "bg-violet-2" },
  { t: "Draft the introduction", m: 30, c: "bg-z-pink" },
  { t: "Draft body paragraphs 1–2", m: 40, c: "bg-z-orange" },
];

export function Solution() {
  return (
    <section id="solution" aria-labelledby="solution-title" className="relative py-24 sm:py-32">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 h-[500px] bg-[radial-gradient(50%_50%_at_70%_50%,rgba(238,143,74,0.12),transparent)]" />
      <Container className="relative">
        <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHeading
              id="solution-title"
              align="left"
              eyebrow="The solution"
              title="One place to turn intentions into action."
              lead="Other apps help you plan. ZERLAY helps you execute. It takes what’s on your mind and turns it into a next step you can actually start."
            />
            <ul className="mt-10 space-y-5">
              {points.map(({ icon: Icon, title, body }, i) => (
                <li key={title} data-reveal style={{ ["--d" as string]: i }} className="flex gap-4">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-violet/25 bg-violet/10 text-violet-3">
                    <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-medium text-fg">{title}</h3>
                    <p className="mt-0.5 text-[15px] text-muted"><span className="[text-wrap:pretty]">{body}</span></p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Visual: intention -> steps */}
          <div className="relative [perspective:1400px]" data-reveal>
            <div className="relative transition-transform duration-700 lg:[transform:rotateY(-10deg)_rotateX(4deg)] lg:hover:[transform:rotateY(-4deg)_rotateX(2deg)]">
              <div className="surface relative p-5 sm:p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-subtle">Intention</p>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line-strong bg-ink-800 px-4 py-3.5">
                  <span className="text-[15px] font-medium">Write my history essay</span>
                  <span className="shrink-0 rounded-full bg-z-pink/10 px-2.5 py-0.5 text-[11px] font-medium text-z-pink">Due Friday</span>
                </div>

                <div className="my-4 flex items-center gap-3 text-xs text-violet-3">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-violet/40" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/30 bg-violet/10 px-3 py-1">
                    <ArrowDown className="size-3.5" aria-hidden="true" /> Broken down by ZERLAY
                  </span>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-violet/40" />
                </div>

                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-subtle">Action</p>
                <ol className="mt-3 space-y-2">
                  {steps.map((s, i) => (
                    <li key={s.t} data-reveal style={{ ["--d" as string]: i + 2 }}
                      className="flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-3.5 py-3 [transform:translateZ(20px)]">
                      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/[0.06] font-mono text-[11px] text-fg-2">{i + 1}</span>
                      <span className="min-w-0 flex-1 text-[14px]">{s.t}</span>
                      <span className={`size-1.5 shrink-0 rounded-full ${s.c}`} aria-hidden="true" />
                      <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-muted">{s.m} min</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-[13px] text-muted">
                  First step: <span className="text-fg">25 minutes</span>. Small enough to start right now.
                </p>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
