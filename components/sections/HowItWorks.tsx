import { MessageSquareText, Wand2, CircleCheckBig, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { TiltCard } from "@/components/ui/TiltCard";

function TellVisual() {
  const t = useTranslations("land.how");
  return (
    <div className="rounded-xl border border-line-strong bg-ink-800 p-3 text-[13px] leading-relaxed text-fg-2">
      {t("tell")}<span className="ml-0.5 inline-block h-4 w-[2px] translate-y-[3px] animate-pulse bg-violet-2" />
    </div>
  );
}
function OrganiseVisual() {
  const t = useTranslations("land.how");
  const items = [[t("o1"), "25m", "bg-z-pink"], [t("o2"), "35m", "bg-violet-2"], [t("o3"), "20m", "bg-z-orange"]] as const;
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
  const t = useTranslations("land.how");
  return (
    <div className="rounded-xl border border-line bg-ink-800 p-3">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="inline-flex items-center gap-2"><span className="grid size-4 place-items-center rounded-full bg-z-green text-ink-950"><Check className="size-3" strokeWidth={3} /></span>{t("done")}</span>
        <span className="font-mono text-[11px] text-z-green">{t("streak")}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-fg/[0.07]"><div className="h-full w-[68%] rounded-full bg-gradient-to-r from-violet to-z-green" /></div>
      <p className="mt-2 font-mono text-[11px] text-muted">{t("pct")}</p>
    </div>
  );
}

const steps = [
  { n: "01", key: "s1", icon: MessageSquareText, visual: <TellVisual /> },
  { n: "02", key: "s2", icon: Wand2, visual: <OrganiseVisual /> },
  { n: "03", key: "s3", icon: CircleCheckBig, visual: <ProgressVisual /> },
] as const;

export function HowItWorks() {
  const t = useTranslations("land.how");
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading id="how-title" eyebrow={t("eyebrow")} title={t("title")} />

        <ol className="relative mt-16 grid gap-5 lg:grid-cols-3 [perspective:1400px]">
          {steps.map(({ n, key, icon: Icon, visual }, i) => (
            <li key={n} data-reveal style={{ ["--d" as string]: i * 2 }} className="relative">
              <TiltCard className="surface h-full p-6 hover:border-line-strong" max={5}>
                <div className="flex items-center justify-between">
                  <span className="relative z-10 grid size-[60px] place-items-center rounded-2xl border border-violet/30 bg-ink-900 font-mono text-xl font-semibold text-violet-3 shadow-[0_0_40px_-8px_rgba(159,178,211,0.6)]">
                    {n}
                  </span>
                  <Icon className="size-5 text-subtle" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="mt-6 text-lg font-semibold leading-snug">{t(`${key}.t`)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`${key}.b`)}</p>
                <div className="tilt-pop pointer-events-none mt-6 select-none" aria-hidden="true">{visual}</div>
              </TiltCard>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
