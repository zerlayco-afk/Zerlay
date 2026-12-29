import { ArrowRight, Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { LogoMark } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/Button";
import { site } from "@/lib/site";

/** Final call to action. Replaces the pre-launch waitlist now that the app is available. */
export function GetStarted() {
  const t = useTranslations("land.start");
  const locale = useLocale();
  const points = [t("p1"), t("p2"), t("p3")];
  return (
    <section id="early-access" aria-labelledby="start-title" className="relative py-24 sm:py-32">
      <Container>
        <div data-reveal className="relative overflow-hidden rounded-[28px] border border-line-strong bg-ink-900 px-5 py-14 text-center sm:px-12 sm:py-20">
          <div aria-hidden="true" className="grid-bg pointer-events-none absolute inset-0 opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[820px] max-w-[140vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(139,169,154,0.35),transparent)]" />
          <div className="relative mx-auto max-w-2xl">
            <LogoMark className="mx-auto size-12" />
            <p className="mt-6 font-mono text-xs uppercase tracking-[0.2em] text-violet-3">{t("tagline")}</p>
            <h2 id="start-title" className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl"><span className="block sm:inline">{t("t1")}</span> <span className="block sm:inline">{t("t2")}</span></h2>
            <ul className="mx-auto mt-8 grid w-fit max-w-lg gap-2 text-left text-[15px] text-fg-2">
              {points.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" />{p}</li>)}
            </ul>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href="/signup" className={buttonClass("primary", "md", "w-full sm:w-auto")}>{t("create")} <ArrowRight className="size-4" /></a>
              <a href={`/demo?lang=${locale}`} className={buttonClass("ghost", "md", "w-full sm:w-auto")}>{t("demo")}</a>
              <a href={`/pricing?lang=${locale}`} className={buttonClass("ghost", "md", "w-full sm:w-auto")}>{t("compare")}</a>
            </div>
            <p className="mt-6 text-[13px] text-subtle">{t.rich("questions", { email: site.email, a: (c) => <a href={`mailto:${site.email}`} className="underline hover:text-fg">{c}</a> })}</p>
          </div>
        </div>
      </Container>
    </section>
  );
}
