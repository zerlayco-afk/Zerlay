import { ArrowRight, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { LogoScene } from "@/components/three/LogoScene";
import { DashboardPreview } from "./DashboardPreview";

/**
 * First screen: a misty panel (pale blue mist in light mode, deep navy in dark mode) with soft mountains,
 * with the headline on the left and the 3D ZERLAY logo on the right (above the text on phones).
 */
export function Hero() {
  const t = useTranslations("land.hero");
  const locale = useLocale();
  return (
    <section id="home" aria-labelledby="hero-title" className="relative pt-24 sm:pt-28">
      <Container className="relative">
        <div className="hero-mist relative overflow-hidden rounded-[28px] border border-line/70 px-5 py-8 text-fg shadow-[var(--card-shadow)] sm:rounded-[36px] sm:px-10 sm:py-12 lg:px-14 lg:py-16">
          {/* soft misty mountains, like a watercolour */}
          <svg aria-hidden="true" viewBox="0 0 1200 400" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] w-full">
            <path d="M0 330 C180 280 300 300 430 250 C560 200 640 260 760 210 C860 170 900 90 1000 60 C1080 40 1140 70 1200 50 L1200 400 L0 400 Z" fill="color-mix(in srgb, #9fb2d3 38%, var(--color-ink-950))" opacity="0.9" />
            <path d="M0 370 C160 340 320 350 480 320 C640 290 760 330 900 260 C1000 210 1080 150 1200 140 L1200 400 L0 400 Z" fill="color-mix(in srgb, #9fb2d3 62%, var(--color-ink-950))" opacity="0.85" />
            <path d="M0 395 C240 380 520 390 760 372 C960 356 1080 330 1200 320 L1200 400 L0 400 Z" fill="var(--color-ink-950)" opacity="0.7" />
          </svg>

          <div className="relative grid items-center gap-4 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
            <div className="text-center lg:text-left">
              <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-ink-900/70 px-3.5 py-1.5 text-[12px] font-medium uppercase tracking-[0.16em] text-fg-2">
                {t("space")}
              </p>

              <h1 id="hero-title" data-reveal style={{ ["--d" as string]: 1 }}
                className="mt-6 text-[2.3rem] font-semibold leading-[1.05] tracking-[-0.035em] min-[420px]:text-[2.7rem] sm:text-[3.4rem] lg:text-[3.5rem] xl:text-[4rem]">
                <span className="block">{t("t1")}</span>
                <span className="block text-violet-3">{t("t2")}</span>
              </h1>

              <p data-reveal style={{ ["--d" as string]: 2 }} className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
                {t("lead")}
              </p>

              <div data-reveal style={{ ["--d" as string]: 3 }} className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <a href="/start" className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-violet px-7 text-[15px] font-semibold text-on-accent shadow-[0_12px_30px_-14px_var(--color-violet)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet sm:w-auto">
                  {t("start")} <ArrowRight className="size-4" aria-hidden="true" />
                </a>
                <ScrollLink to="features" className="inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-[15px] font-medium text-fg transition hover:bg-fg/[0.05] sm:w-auto">
                  {t("explore")}
                </ScrollLink>
              </div>

              <p data-reveal style={{ ["--d" as string]: 4 }} className="mt-5 text-[13px] text-muted">
                {t("note")} <a href={`/demo?lang=${locale}`} className="text-fg underline underline-offset-2 hover:text-violet-3">{t("demo")}</a>
              </p>
            </div>

            <div className="order-first lg:order-none" data-reveal>
              <LogoScene className="mx-auto aspect-square w-full max-w-[240px] sm:max-w-[320px] lg:max-w-[460px]" />
            </div>
          </div>
        </div>

        <div className="relative mt-14 pb-8 sm:mt-20 lg:mt-16">
          <DashboardPreview />
        </div>

        <ScrollLink to="features" className="mx-auto mt-6 hidden w-fit items-center gap-2 rounded-full px-3 py-1 text-xs text-subtle transition hover:text-fg-2 sm:flex">
          {t("scroll")} <ChevronDown className="size-3.5 animate-bounce" />
        </ScrollLink>
      </Container>
    </section>
  );
}
