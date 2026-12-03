import { ArrowRight, ChevronDown } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { LogoScene } from "@/components/three/LogoScene";
import { DashboardPreview } from "./DashboardPreview";

export function Hero() {
  return (
    <section id="home" aria-labelledby="hero-title" className="relative overflow-hidden pt-28 sm:pt-32">
      {/* atmosphere */}
      <div aria-hidden="true" className="grid-bg pointer-events-none absolute inset-0 h-[900px]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[-280px] h-[700px] w-[1100px] max-w-[160vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,0.28),transparent)]" />

      <Container className="relative">
        <div className="grid items-center gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-4">
          <div className="order-2 text-center lg:order-1 lg:text-left">
            <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-white/[0.03] py-1 pl-1.5 pr-3.5 text-[13px] text-fg-2">
              <span className="whitespace-nowrap rounded-full bg-violet/20 px-2 py-0.5 font-mono text-[11px] font-medium text-violet-3">ZERO DELAY. REAL PROGRESS.</span>
              <span className="hidden sm:inline">Your AI-powered productivity companion</span>
            </p>

            <h1 id="hero-title" data-reveal style={{ ["--d" as string]: 1 }}
              className="mt-6 text-[2.3rem] font-semibold leading-[1.04] min-[420px]:text-[2.75rem] tracking-[-0.04em] sm:text-6xl lg:text-[3.6rem] xl:text-[4.25rem]">
              <span className="lg:whitespace-nowrap">Stop procrastinating.</span>
              <br />
              <span className="text-gradient lg:whitespace-nowrap">Start executing.</span>
            </h1>

            <p data-reveal style={{ ["--d" as string]: 2 }} className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
              Other apps help you plan. ZERLAY helps you execute. Turn overwhelming tasks into small steps, work through them in Smart Execution Mode, and earn XP for every focus session you finish.
            </p>

            <div data-reveal style={{ ["--d" as string]: 3 }} className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
              <a href="/signup" className={buttonClass("primary", "md", "w-full sm:w-auto")}>
                Start free <ArrowRight className="size-4" />
              </a>
              <ButtonLink to="features" variant="ghost" className="w-full sm:w-auto">
                Explore Features
              </ButtonLink>
            </div>

            <p data-reveal style={{ ["--d" as string]: 4 }} className="mt-6 text-[13px] text-subtle">
              Free plan available · No card needed · <a href="/demo" className="text-fg-2 underline underline-offset-2 hover:text-fg">Try the demo first</a>
            </p>
          </div>

          <div className="order-1 lg:order-2" data-reveal>
            <LogoScene className="mx-auto aspect-square w-full max-w-[260px] sm:max-w-[340px] lg:max-w-[500px]" />
          </div>
        </div>

        <div className="relative mt-14 pb-8 sm:mt-20 lg:mt-16">
          <DashboardPreview />
        </div>

        <ScrollLink to="problem" className="mx-auto mt-6 hidden w-fit items-center gap-2 rounded-full px-3 py-1 text-xs text-subtle transition hover:text-fg-2 sm:flex">
          Scroll to learn more <ChevronDown className="size-3.5 animate-bounce" />
        </ScrollLink>
      </Container>
    </section>
  );
}
