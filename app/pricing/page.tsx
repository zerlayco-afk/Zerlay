import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { getConfig, TIERS, COMPARE_ROWS, EDU_TIERS, TEACHER_FREE } from "@/lib/server/config";
import { getTier } from "@/lib/server/entitlements";
import { paymentMode } from "@/lib/server/payments";
import { hasDatabase } from "@/lib/server/db";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Container } from "@/components/ui/Container";
import { Footer } from "@/components/sections/Footer";
import { PricingTable } from "@/components/billing/PricingTable";
import { DEFAULT_PLANS } from "@/lib/server/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pricing",
  description: "ZERLAY plans: Free, Silver, Gold and Diamond. Start free; upgrade for more AI coaching, planning and analytics.",
  alternates: { canonical: "/pricing" },
};


export default async function PricingPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const sp = await searchParams;
  const user = hasDatabase() ? await getUser() : null;
  const cfg = hasDatabase() ? await getConfig() : { plans: DEFAULT_PLANS };
  const current = user ? await getTier(user.id) : null;
  const plans = TIERS.map((t) => cfg.plans[t]);
  const mode = paymentMode();
  const local = mode.kind !== "stripe";
  return (
    <main id="main" className="zapp min-h-dvh" data-theme="site">
      <header className="border-b border-line">
        <Container className="flex h-16 items-center justify-between">
          <Logo homePage={false} />
          <nav className="flex items-center gap-2 text-[14px]">
            <ThemeToggle />
            {user ? <Link href="/app" className="rounded-full bg-fg px-4 py-2 font-medium text-ink-950">Open app</Link> : <><Link href="/login" className="px-3 py-2 text-muted hover:text-fg">Sign in</Link><Link href="/signup" className="rounded-full bg-fg px-4 py-2 font-medium text-ink-950">Start free</Link></>}
          </nav>
        </Container>
      </header>
      <Container>
        <div className="mx-auto max-w-2xl py-14 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-3">Pricing</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Zero delay. Real progress.</h1>
          <p className="mt-4 text-[16px] text-muted">The Free plan is a complete productivity system. Upgrade when you want more AI coaching, planning and insight.</p>
          {sp.checkout === "canceled" ? <p className="mt-4 text-[13.5px] text-z-orange">Checkout was canceled. You weren’t charged.</p> : null}
        </div>
        <PricingTable plans={plans.map((p) => ({ tier: p.tier, name: p.name, tagline: p.tagline, priceMonthly: local ? p.localPriceMonthly : p.priceMonthly, priceYearly: local ? p.localPriceYearly : p.priceYearly, aiDaily: p.aiDaily, highlights: p.highlights }))}
          current={current} signedIn={!!user} paymentsEnabled={mode.kind !== "none"} currency={mode.currency} prepaid={mode.kind !== "stripe"} testMode={mode.kind === "prepaid" && mode.provider.testMode()} />

        <section className="mt-20" aria-labelledby="compare">
          <h2 id="compare" className="mb-2 text-center text-2xl font-semibold">Compare plans</h2>
          <p className="mb-6 text-center text-[12.5px] text-subtle sm:hidden">Swipe the table sideways to see every plan.</p>
          <div className="overflow-x-auto rounded-2xl border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-3" tabIndex={0} role="region" aria-label="Plan comparison table, scrolls sideways">
            <table className="w-full min-w-[640px] table-fixed text-[13.5px]">
              <thead><tr className="border-b border-line bg-ink-900 text-left"><th className="sticky left-0 z-10 w-[150px] bg-ink-900 px-4 py-3 font-medium after:pointer-events-none after:absolute after:inset-y-0 after:-right-3 after:w-3 after:bg-gradient-to-r after:from-black/[0.07] after:to-transparent after:content-[''] before:absolute before:inset-y-0 before:right-0 before:w-px before:bg-line before:content-[''] sm:w-[36%] lg:w-[30%]">Feature</th>{plans.map((p) => <th key={p.tier} className={`px-4 py-3 text-center font-medium ${p.tier === "gold" ? "text-gold" : ""}`}>{p.name}</th>)}</tr></thead>
              <tbody>
                {COMPARE_ROWS.map(({ label, value }) => (
                  <tr key={label} className="border-b border-line last:border-0">
                    <td className="sticky left-0 z-10 bg-ink-950 px-4 py-3 text-fg-2 after:pointer-events-none after:absolute after:inset-y-0 after:-right-3 after:w-3 after:bg-gradient-to-r after:from-black/[0.07] after:to-transparent after:content-[''] before:absolute before:inset-y-0 before:right-0 before:w-px before:bg-line before:content-['']">{label}</td>
                    {plans.map((p) => value(p)).map((v, i) => <td key={i} className="px-4 py-3 text-center">{v === true ? <Check className="mx-auto size-4 text-z-green" aria-label="Included" /> : v === false ? <Minus className="mx-auto size-4 text-subtle" aria-label="Not included" /> : v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-20" aria-labelledby="edu" data-testid="edu">
          <div className="text-center">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-3">ZERLAY EDU</p>
            <h2 id="edu" className="mt-2 text-2xl font-semibold">For teachers and schools <span className="ml-1 align-middle rounded-full bg-z-orange/10 px-2.5 py-0.5 text-[12px] font-semibold text-z-orange">Coming soon</span></h2>
            <p className="mx-auto mt-2 max-w-xl text-[14px] text-muted">EDU is not on sale yet and has no price. Until it launches, any teacher account can run up to {TEACHER_FREE.maxClasses} classes with up to {TEACHER_FREE.maxStudents} students each for free. Students keep their own plan.</p>
          </div>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {EDU_TIERS.map((e) => (
              <li key={e.id} className="rounded-2xl border border-line bg-ink-900 p-5">
                <h3 className="font-semibold">{e.name}</h3>
                <p className="mt-0.5 text-[13px] text-muted">{e.students}</p>
                <p className="mt-3 text-[13px] font-medium text-z-orange">Coming soon</p>
                <ul className="mt-3 space-y-2 text-[13.5px]">{e.points.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" /><span className="text-fg-2">{x}</span></li>)}</ul>
              </li>
            ))}
          </ul>
        </section>
      </Container>
      <div className="mt-24"><Footer homePage={false} /></div>
    </main>
  );
}
