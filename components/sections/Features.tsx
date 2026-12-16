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
import { useLocale, useTranslations } from "next-intl";

type Status = "free" | "gold";

function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("land.features");
  return status === "free" ? (
    <Badge tone="green"><span className="size-1.5 rounded-full bg-z-green" />{t("free")}</Badge>
  ) : (
    <Badge tone="neutral"><span className="size-1.5 rounded-full bg-yellow-500" />{t("gold")}</Badge>
  );
}

/* ---------- Small product vignettes ---------- */
function AssistantVisual() {
  const t = useTranslations("land.features.v");
  return (
    <div className="space-y-2 text-[12.5px]">
      <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-violet px-3 py-2 text-on-accent">{t("ask")}</p>
      <div className="max-w-[88%] rounded-2xl rounded-tl-md border border-line bg-ink-800 px-3 py-2 text-fg-2">
        {t("reply")}
      </div>
      <div className="flex gap-1.5 pl-1">
        <span className="rounded-full border border-violet/30 bg-violet/10 px-2.5 py-1 text-[11px] text-violet-3">{t("steps")}</span>
        <span className="rounded-full border border-line-strong px-2.5 py-1 text-[11px] text-muted">{t("next")}</span>
      </div>
    </div>
  );
}
function TasksVisual() {
  const t = useTranslations("land.features.v");
  const rows = [[t("r1"), true, "bg-z-pink"], [t("r2"), true, "bg-z-orange"], [t("r3"), false, "bg-z-blue"]] as const;
  return (
    <ul className="space-y-1.5">
      {rows.map(([t, d, c]) => (
        <li key={t} className="flex items-center gap-2.5 rounded-lg border border-line bg-ink-800/70 px-3 py-2 text-[12.5px]">
          <span className={`grid size-4 place-items-center rounded-full ${d ? "bg-z-green text-ink-950" : "border border-fg/25"}`}>{d ? <Check className="size-3" strokeWidth={3} /> : null}</span>
          <span className={`flex-1 ${d ? "text-muted line-through decoration-fg/25" : ""}`}>{t}</span>
          <span className={`size-1.5 rounded-full ${c}`} />
        </li>
      ))}
    </ul>
  );
}
function PlanningVisual() {
  const days = useTranslations("land.features.v")("days").split(",");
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
  const t = useTranslations("land.features.v");
  const b = (c: ReactNode) => <span className="text-fg">{c}</span>;
  return (
    <div className="flex items-center gap-4">
      <div className="relative size-20 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="42" fill="none" className="stroke-fg/10" strokeWidth="7" />
          <circle cx="50" cy="50" r="42" fill="none" stroke="#f472b6" strokeWidth="7" strokeLinecap="round" strokeDasharray="263.9" strokeDashoffset="95" />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-mono text-sm font-semibold">16:04</span>
      </div>
      <div className="space-y-1.5 text-[12px] text-muted">
        <p>{t.rich("focus", { b })}</p>
        <p>{t.rich("break", { b })}</p>
        <p>{t.rich("round", { b })}</p>
      </div>
    </div>
  );
}
function ProgressVisual() {
  const t = useTranslations("land.features.v");
  const bars = [35, 52, 44, 70, 62, 85, 78];
  return (
    <div>
      <div className="flex h-20 items-end gap-1.5">
        {bars.map((b, i) => <span key={i} className={`flex-1 rounded-t-md ${i === 5 ? "bg-z-green" : "bg-z-green/25"}`} style={{ height: `${b}%` }} />)}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-subtle"><span>{t("mon")}</span><span>{t("sun")}</span></div>
    </div>
  );
}
function GamificationVisual() {
  const t = useTranslations("land.features.v");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-z-orange/30 bg-z-orange/10 px-3 py-2 text-[12.5px] text-z-orange"><Flame className="size-4" />{t("streak")}</span>
      <span className="grid size-10 place-items-center rounded-xl border border-violet/30 bg-violet/10 text-violet-3"><Medal className="size-5" /></span>
      <span className="grid size-10 place-items-center rounded-xl border border-z-blue/30 bg-z-blue/10 text-z-blue"><Star className="size-5" /></span>
      <span className="grid size-10 place-items-center rounded-xl border border-dashed border-line-strong text-subtle"><Trophy className="size-5" /></span>
    </div>
  );
}
function AdaptiveVisual() {
  const t = useTranslations("land.features.v");
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-ink-800/60 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-subtle">{t("before")}</p>
        <p className="mt-2 rounded-md bg-z-pink/15 px-2 py-1.5 text-[12px] text-z-pink line-through decoration-z-pink/50">{t("essay18")}</p>
        <p className="mt-1.5 rounded-md bg-fg/5 px-2 py-1.5 text-[12px] text-muted">{t("rev19")}</p>
      </div>
      <div className="rounded-xl border border-violet/30 bg-violet/[0.07] p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-violet-3">{t("adjusted")}</p>
        <p className="mt-2 rounded-md bg-fg/5 px-2 py-1.5 text-[12px] text-fg-2">{t("rev18")}</p>
        <p className="mt-1.5 rounded-md bg-z-pink/15 px-2 py-1.5 text-[12px] text-z-pink">{t("essayWed")}</p>
      </div>
    </div>
  );
}

type Feature = { icon: typeof Sparkles; key: string; status: Status; visual: ReactNode; span: string; accent: string; demo?: string };

const features: Feature[] = [
  { icon: Sparkles, key: "f1", status: "free", visual: <AssistantVisual />, span: "lg:col-span-2", accent: "text-violet-3", demo: "demo" },
  { icon: ListChecks, key: "f2", status: "free", visual: <TasksVisual />, span: "", accent: "text-z-green", demo: "dashboard" },
  { icon: CalendarClock, key: "f3", status: "free", visual: <PlanningVisual />, span: "", accent: "text-z-blue" },
  { icon: Timer, key: "f4", status: "free", visual: <FocusVisual />, span: "", accent: "text-z-pink", demo: "dashboard-focus" },
  { icon: ChartColumnIncreasing, key: "f5", status: "free", visual: <ProgressVisual />, span: "", accent: "text-z-green", demo: "progress" },
  { icon: Trophy, key: "f6", status: "free", visual: <GamificationVisual />, span: "", accent: "text-z-orange" },
  { icon: RefreshCcw, key: "f7", status: "gold", visual: <AdaptiveVisual />, span: "lg:col-span-2", accent: "text-violet-3" },
];

export function Features() {
  const locale = useLocale();
  const t = useTranslations("land.features");
  return (
    <section id="features" aria-labelledby="features-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="features-title"
          eyebrow={t("eyebrow")}
          title={t("title")}
          lead={t("lead")}
        />

        <div data-reveal className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-muted">
          <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-z-green" />{t("free")}</span>
          <span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-yellow-500" />{t("gold")}</span>
          <a href={`/pricing?lang=${locale}`} className="text-subtle underline hover:text-fg">{t("compare")}</a>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, key, status, visual, span, accent, demo }, i) => (
            <div key={key} data-reveal style={{ ["--d" as string]: i % 3 }} className={`${span} ${i === 6 ? "md:col-span-2" : ""}`}>
              <TiltCard className="surface flex h-full flex-col overflow-hidden p-6 hover:border-line-strong">
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid size-10 place-items-center rounded-xl border border-line bg-fg/[0.04] ${accent}`}>
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <StatusBadge status={status} />
                </div>
                <h3 className="mt-5 text-lg font-semibold">{t(`${key}.t`)}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t(`${key}.b`)}</p>
                {demo ? (
                  <ScrollLink to={demo} className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-md text-[13px] font-medium text-violet-3 transition hover:text-violet-2">
                    {t(`${key}.demo`)} <ArrowRight className="size-3.5" aria-hidden="true" />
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
