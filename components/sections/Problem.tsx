import { Compass, Layers, Hourglass, Shuffle, Repeat } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";

const problems = [
  { icon: Compass, key: "p1", tone: "text-z-blue" },
  { icon: Layers, key: "p2", tone: "text-z-pink" },
  { icon: Hourglass, key: "p3", tone: "text-z-orange" },
  { icon: Shuffle, key: "p4", tone: "text-violet-2" },
  { icon: Repeat, key: "p5", tone: "text-z-green" },
] as const;

export function Problem() {
  const t = useTranslations("land.problem");
  return (
    <section id="problem" aria-labelledby="problem-title" className="relative py-24 sm:py-32">
      <Container>
        <SectionHeading
          id="problem-title"
          eyebrow={t("eyebrow")}
          title={t("title")}
          lead={t("lead")}
        />

        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {problems.map(({ icon: Icon, key, tone }, i) => (
            <li
              key={key}
              data-reveal
              style={{ ["--d" as string]: i }}
              className={`surface group relative overflow-hidden p-6 ${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${i === 4 ? "sm:col-span-2 lg:col-span-3" : ""}`}
            >
              <div className="flex items-start justify-between gap-4">
                <span className={`grid size-10 place-items-center rounded-xl border border-line bg-fg/[0.03] ${tone}`}>
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="rounded-full border border-dashed border-line-strong px-3 py-1 font-mono text-[11px] italic text-subtle transition-colors group-hover:text-fg-2">
                  “{t(`${key}.q`)}”
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold">{t(`${key}.t`)}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`${key}.b`)}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
