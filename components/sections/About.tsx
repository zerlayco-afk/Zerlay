import { useTranslations } from "next-intl";
import Image from "next/image";
import { Container } from "@/components/ui/Container";

const values = ["v1", "v2", "v3"] as const;
/** The two co-founders, with their own photos (public/founders, resized, no metadata). */
const founders = [
  { id: "nurlan", name: "Nurlan Nuri", photo: "/founders/nurlan-nuri-2.webp" },
  { id: "togrul", name: "Togrul Yusifzade", photo: "/founders/togrul-yusifzade-2.webp" },
] as const;

export function About() {
  const t = useTranslations("land.about");
  return (
    <section id="about" aria-labelledby="about-title" className="relative py-24 sm:py-32">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div data-reveal>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-violet-3">{t("eyebrow")}</p>
            <h2 id="about-title" className="mt-4 text-3xl font-semibold leading-[1.1] sm:text-4xl lg:text-[2.75rem]">
              <span className="text-gradient">ZER</span><span className="text-subtle">o de</span><span className="text-gradient">LAY</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted sm:text-lg">
              {t("name")}
            </p>
          </div>

          <div data-reveal style={{ ["--d" as string]: 1 }}>
            <blockquote className="relative border-l-2 border-violet pl-6 text-xl leading-relaxed text-fg sm:text-2xl">
              {t("quote")}
            </blockquote>
            <p className="mt-6 text-[13px] text-subtle">
              {t("medical")}
            </p>
          </div>
        </div>
        <ul data-reveal className="mt-14 grid gap-3 sm:grid-cols-3">
          {values.map((v) => (
            <li key={v} className="surface p-5">
              <h3 className="font-medium">{t(`${v}.t`)}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t(`${v}.b`)}</p>
            </li>
          ))}
        </ul>

        <div className="mt-20" data-testid="founders">
          <h3 data-reveal className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{t("founders.title")}</h3>
          <ul className="mx-auto mt-10 grid max-w-4xl gap-6 sm:grid-cols-2">
            {founders.map((f, i) => (
              <li key={f.id} data-reveal style={{ ["--d" as string]: i + 1 }}
                className="flex flex-col overflow-hidden rounded-3xl border border-line/70 bg-ink-900 shadow-[var(--card-shadow)]">
                <div className="relative aspect-square w-full bg-ink-800 sm:aspect-[4/5]">
                  <Image src={f.photo} alt={t("founders.photo", { name: f.name })} fill sizes="(min-width: 640px) 440px, 100vw" className="object-cover object-top" />
                </div>
                <div className="p-6">
                  <p className="text-[18px] font-semibold tracking-tight">{f.name}</p>
                  <p className="mt-0.5 text-[13px] font-medium uppercase tracking-[0.12em] text-violet-3">{t("founders.role")}</p>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{t(`founders.${f.id}`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
