import type { ReactNode } from "react";
import {
  Sparkles, ListChecks, CalendarClock, Timer, ChartColumnIncreasing, Trophy, RefreshCcw, Check, Flame, Medal, Star,
} from "lucide-react";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TiltCard } from "@/components/ui/TiltCard";
import { Badge } from "@/components/ui/Badge";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { ArrowRight } from "lucide-react";

type Status = "free" | "gold";

function StatusBadge({ status }: { status: Status }) {
  return status === "free" ? (
    <Badge tone="green"><span className="size-1.5 rounded-full bg-z-green" />In the Free plan</Badge>
  ) : (
    <Badge tone="neutral"><span className="size-1.5 rounded-full bg-yellow-500" />Gold and Diamond</Badge>
  );
}

/* ---------- Small product vignettes ---------- */
function AssistantVisual() {
  return (
    <div className="space-y-2 text-[12.5px]">
      <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-violet px-3 py-2 text-on-accent">I have a test Friday and a project due Monday.</p>
      <div className="max-w-[88%] rounded-2xl rounded-tl-md border border-line bg-ink-800 px-3 py-2 text-fg-2">
        Let’s split both into steps. Start with 20 minutes of test revision tonight.
      </div>
      <div className="flex gap-1.5 pl-1">
        <span className="rounded-full border border-violet/30 bg-violet/10 px-2.5 py-1 text-[11px] text-violet-3">Show the steps</span>
        <span className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] text-muted">What’s next?</span>
      </div>
    </div>
  );
}
function TasksVisual() {
  const rows = [["Lab report draft", true, "bg-z-pink"], ["Read chapter 6", true, "bg-z-orange"], ["Reply to group chat", false, "bg-z-blue"]] as const;
  return (
    <ul className="space-y-1.5">
      {rows.map(([t, d, c]) => (
        <li key={t} className="flex items-center gap-2.5 rounded-lg border border-line bg-ink-800/70 px-3 py-2 text-[12.5px]">
          <span className={`grid size-4 place-items-center rounded-full ${d ? "bg-z-green text-ink-950" : "border border-white/25"}`}>{d ? <Check className="size-3" strokeWidth={3} /> : null}</span>
          <span className={`flex-1 ${d ? "text-muted line-through decoration-white/25" : ""}`}>{t}</span>
          <span className={`size-1.5 rounded-full ${c}`} />
        </li>
      ))}
    </ul>
  );
}
function PlanningVisual() {
  const days = ["M", "T", "W", "T", "F"];
  const blocks = [[["bg-z-blue", 40], ["bg-violet-2", 30]], [["bg-z-pink", 55]], [["bg-z-orange", 30], ["bg-z-blue", 25]], [["bg-violet-2", 45]], [["bg-z-green", 20]]] as const;
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {days.map((d, i) => (
        <div key={i} className="flex flex-col gap-1">
          <span className="text-center font-mono text-[10px] text-subtle">{d}</span>
          <div className="flex h-24 flex-col gap-1 rounded-lg border border-line bg-ink-800/60 p-1">
            {blocks[i].map(([c, h], j) => <span key={j} className={`rounded ${c} opacity-80`} style={{ height: `${h}%` }} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
function FocusVisual() {
  return (
    <div className="flex items-center gap-4">
      <div className="relative size-20 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
          <circle cx="50" cy="50" r="42" fill="none" stroke="#f472b6" strokeWidth="7" strokeLinecap="round" strokeDasharray="263.9" strokeDashoffset="95" />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-mono text-sm font-semibold">16:04</span>
      </div>
      <div className="space-y-1.5 text-[12px] text-muted">
        <p><span className="text-fg">25 min</span> focus</p>
        <p><span className="text-fg">5 min</span> break</p>
        <p>Round <span className="text-fg">2 of 4</span></p>
      </div>
    </div>
  );
}
function ProgressVisual() {
  const bars = [35, 52, 44, 70, 62, 85, 78];
  return (
    <div>
      <div className="flex h-20 items-end gap-1.5">
        {bars.map((b, i) => <span key={i} className={`flex-1 rounded-t-md ${i === 5 ? "bg-z-green" : "bg-z-green/25"}`} style={{ height: `${b}%` }} />)}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-subtle"><span>Mon</span><span>Sun</span></div>
    </div>
  );
}
function GamificationVisual() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-z-orange/30 bg-z-orange/10 px-3 py-2 text-[12.5px] text-z-orange"><Flame className="size-4" />7-day streak</span>
      <span className="grid size-10 place-items-center rounded-xl border border-violet/30 bg-violet/10 text-violet-3"><Medal className="size-5" /></span>
      <span className="grid size-10 place-items-center rounded-xl border border-z-blue/30 bg-z-blue/10 text-z-blue"><Star className="size-5" /></span>
      <span className="grid size-10 place-items-center rounded-xl border border-dashed border-line-strong text-subtle"><Trophy className="size-5" /></span>
    </div>
  );
}
function AdaptiveVisual() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-ink-800/60 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-subtle">Before</p>
        <p className="mt-2 rounded-md bg-z-pink/15 px-2 py-1.5 text-[12px] text-z-pink line-through decoration-z-pink/50">Essay draft · 18:00</p>
        <p className="mt-1.5 rounded-md bg-white/5 px-2 py-1.5 text-[12px] text-muted">Revision · 19:00</p>
      </div>
      <div className="rounded-xl border border-violet/30 bg-violet/[0.07] p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-violet-3">Adjusted</p>
        <p className="mt-2 rounded-md bg-white/5 px-2 py-1.5 text-[12px] text-fg-2">Revision · 18:00</p>
        <p className="mt-1.5 rounded-md bg-z-pink/15 px-2 py-1.5 text-[12px] text-z-pink">Essay draft · Wed 16:00</p>
      </div>
    </div>
  );
}

type Feature = { icon: typeof Sparkles; title: string; body: string; status: Status; visual: ReactNode; span: string; accent: string; demo?: { to: string; label: string } };

const features: Feature[] = [
  { icon: Sparkles, title: "AI Productivity Assistant", body: "An AI companion that helps you organise responsibilities, break down tasks and decide what to do next.", status: "free", visual: <AssistantVisual />, span: "lg:col-span-2", accent: "text-violet-3", demo: { to: "demo", label: "Try the assistant demo" } },
  { icon: ListChecks, title: "Smart Task Management", body: "Manage assignments, projects, deadlines and personal responsibilities.", status: "free", visual: <TasksVisual />, span: "", accent: "text-z-green", demo: { to: "dashboard", label: "Try the task list" } },
  { icon: CalendarClock, title: "Personalised Planning", body: "Generate realistic plans based on deadlines, priorities and available time.", status: "free", visual: <PlanningVisual />, span: "", accent: "text-z-blue" },
  { icon: Timer, title: "Focus Mode", body: "Structured focus sessions and breaks to support concentration.", status: "free", visual: <FocusVisual />, span: "", accent: "text-z-pink", demo: { to: "dashboard-focus", label: "Try the focus timer" } },
  { icon: ChartColumnIncreasing, title: "Progress Tracking", body: "Visualise completed tasks, achievements and productivity trends.", status: "free", visual: <ProgressVisual />, span: "", accent: "text-z-green", demo: { to: "progress", label: "See a sample week" } },
  { icon: Trophy, title: "Gamification", body: "Build consistency through XP, levels, achievements, streaks and challenges.", status: "free", visual: <GamificationVisual />, span: "", accent: "text-z-orange" },
  { icon: RefreshCcw, title: "Adaptive Planning", body: "Adjust plans when priorities change or tasks take longer than expected.", status: "gold", visual: <AdaptiveVisual />, span: "lg:col-span-2", accent: "text-violet-3" },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="features-title"
          eyebrow="Features"
          title="Everything you need to go from stuck to started."
          lead="ZERLAY combines AI, smart task management, personalised planning, focus sessions, habits and progress analytics in one calm workspace."
        />

        <div data-reveal className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-muted">
          <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-z-green" />In the Free plan</span>
          <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-yellow-500" />Gold and Diamond</span>
          <a href="/pricing" className="text-subtle underline hover:text-fg">Compare plans</a>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body, status, visual, span, accent, demo }, i) => (
            <div key={title} data-reveal style={{ ["--d" as string]: i % 3 }} className={`${span} ${i === 6 ? "md:col-span-2" : ""}`}>
              <TiltCard className="surface flex h-full flex-col overflow-hidden p-6 hover:border-line-strong">
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid size-10 place-items-center rounded-xl border border-line bg-white/[0.04] ${accent}`}>
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <StatusBadge status={status} />
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{body}</p>
                {demo ? (
                  <ScrollLink to={demo.to} className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-md text-[13px] font-medium text-violet-3 transition hover:text-violet-2">
                    {demo.label} <ArrowRight className="size-3.5" aria-hidden="true" />
                  </ScrollLink>
                ) : null}
                <div className="tilt-pop pointer-events-none mt-6 flex-1 content-end select-none" aria-hidden="true">{visual}</div>
              </TiltCard>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
