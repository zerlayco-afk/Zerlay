import { MessageSquareText, Wand2, CircleCheckBig, Check } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TiltCard } from "@/components/ui/TiltCard";

function TellVisual() {
  return (
    <div className="rounded-xl border border-line-strong bg-ink-800 p-3 text-[13px] leading-relaxed text-fg-2">
      Maths homework, two history chapters, English presentation on Thursday<span className="ml-0.5 inline-block h-4 w-[2px] translate-y-[3px] animate-pulse bg-violet-2" />
    </div>
  );
}
function OrganiseVisual() {
  const items = [["Maths: exercises 1–3", "25m", "bg-z-pink"], ["English: outline", "35m", "bg-violet-2"], ["History: chapter 1", "20m", "bg-z-orange"]] as const;
  return (
    <ul className="space-y-1.5">
      {items.map(([t, m, c]) => (
        <li key={t} className="flex items-center gap-2.5 rounded-lg border border-line bg-ink-800 px-3 py-2 text-[12.5px]">
          <span className={`size-1.5 rounded-full ${c}`} />
          <span className="flex-1">{t}</span>
          <span className="font-mono text-[11px] text-muted">{m}</span>
        </li>
      ))}
    </ul>
  );
}
function ProgressVisual() {
  return (
    <div className="rounded-xl border border-line bg-ink-800 p-3">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="inline-flex items-center gap-2"><span className="grid size-4 place-items-center rounded-full bg-z-green text-ink-950"><Check className="size-3" strokeWidth={3} /></span>Maths done</span>
        <span className="font-mono text-[11px] text-z-green">+1 streak</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full w-[68%] rounded-full bg-gradient-to-r from-violet to-z-green" /></div>
      <p className="mt-2 font-mono text-[11px] text-muted">68% of tonight’s plan</p>
    </div>
  );
}

const steps = [
  { n: "01", icon: MessageSquareText, title: "Tell ZERLAY what you need to accomplish.", body: "Type it the way you’d say it to a friend. Deadlines, worries, half-formed plans: all of it.", visual: <TellVisual /> },
  { n: "02", icon: Wand2, title: "Let your AI assistant organise it.", body: "ZERLAY sorts your responsibilities, sets priorities and breaks everything into manageable steps.", visual: <OrganiseVisual /> },
  { n: "03", icon: CircleCheckBig, title: "Focus, complete tasks and track your progress.", body: "Work through one step at a time with focus sessions, and watch your progress add up.", visual: <ProgressVisual /> },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading id="how-title" eyebrow="How it works" title="Three steps from overwhelmed to on track." />

        <ol className="relative mt-16 grid gap-5 lg:grid-cols-3 [perspective:1400px]">
          {/* connector */}
          <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-[44px] hidden h-px bg-gradient-to-r from-violet/0 via-violet/50 to-violet/0 lg:block" />
          {steps.map(({ n, icon: Icon, title, body, visual }, i) => (
            <li key={n} data-reveal style={{ ["--d" as string]: i * 2 }} className="relative">
              <TiltCard className="surface h-full p-6 hover:border-line-strong" max={5}>
                <div className="flex items-center justify-between">
                  <span className="relative z-10 grid size-[60px] place-items-center rounded-2xl border border-violet/30 bg-ink-900 font-mono text-xl font-semibold text-violet-3 shadow-[0_0_40px_-8px_rgba(139,92,246,0.6)]">
                    {n}
                  </span>
                  <Icon className="size-5 text-subtle" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="mt-6 text-lg font-semibold leading-snug">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
                <div className="tilt-pop pointer-events-none mt-6 select-none" aria-hidden="true">{visual}</div>
              </TiltCard>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
