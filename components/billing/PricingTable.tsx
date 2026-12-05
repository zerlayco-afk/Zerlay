"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Sparkles, Crown, Gem, Medal } from "lucide-react";
import { startCheckout } from "@/lib/actions/billing";

export type PlanCard = { tier: "free" | "silver" | "gold" | "diamond"; name: string; tagline: string; priceMonthly: number; priceYearly: number; aiDaily: number; highlights: string[] };

const icons = { free: Sparkles, silver: Medal, gold: Crown, diamond: Gem } as const;

export function PricingTable({ plans, current, signedIn, paymentsEnabled, currency, prepaid, testMode }: { plans: PlanCard[]; current: string | null; signedIn: boolean; paymentsEnabled: boolean; currency: string; prepaid: boolean; testMode: boolean }) {
  const fmt = (n: number) => new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const router = useRouter();
  const rank = (t: string) => ["free", "silver", "gold", "diamond"].indexOf(t);

  const choose = (tier: PlanCard["tier"]) => {
    if (!signedIn) { router.push(`/signup?plan=${tier}`); return; }
    if (tier === "free") { router.push("/app/billing"); return; }
    setBusy(tier); setMsg(null);
    start(async () => {
      const r = await startCheckout({ tier, interval });
      setBusy(null);
      if (!r.ok) { setMsg({ tone: "error", text: r.error }); return; }
      if (r.data.url) { if (r.data.url.startsWith("/")) router.push(r.data.url); else window.location.href = r.data.url; }
      else { setMsg({ tone: "info", text: "Plan change requested. It applies as soon as Stripe confirms it, usually within a few seconds." }); router.push("/app/billing?change=requested"); }
    });
  };

  return (
    <div>
      <div className="mb-8 flex justify-center">
        <div className="inline-flex items-center rounded-full border border-line-strong bg-fg/[0.03] p-1" role="group" aria-label="Billing period">
          {(["month", "year"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={interval === v} onClick={() => setInterval(v)} className={`rounded-full px-4 py-1.5 text-[13.5px] transition ${interval === v ? "bg-fg text-ink-950" : "text-muted hover:text-fg"}`}>
              {v === "month" ? "Monthly" : "Annual"}{v === "year" ? <span className={`ml-1.5 text-[11px] font-semibold ${interval === v ? "text-z-green" : "text-z-green"}`}>Save up to 30%</span> : null}
            </button>
          ))}
        </div>
      </div>
      {msg ? <p role={msg.tone === "error" ? "alert" : "status"} className={`mx-auto mb-6 max-w-xl rounded-xl border px-4 py-3 text-center text-[13.5px] ${msg.tone === "error" ? "border-z-pink/30 bg-z-pink/[0.07]" : "border-violet/30 bg-violet/[0.07]"}`}>{msg.text}</p> : null}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const Icon = icons[p.tier];
          const gold = p.tier === "gold";
          const price = interval === "month" ? p.priceMonthly : p.priceYearly;
          const perMonth = interval === "year" && p.priceYearly ? p.priceYearly / 12 : null;
          const saving = p.priceMonthly ? Math.round((1 - p.priceYearly / (p.priceMonthly * 12)) * 100) : 0;
          const isCurrent = current === p.tier;
          const cta = isCurrent && prepaid && paymentsEnabled ? `Add 1 ${interval === "month" ? "month" : "year"}` : isCurrent ? "Current plan" : !signedIn ? (p.tier === "free" ? "Start free" : `Get ${p.name}`) : current && rank(p.tier) < rank(current) ? (p.tier === "free" ? "Manage plan" : `Switch to ${p.name}`) : `Upgrade to ${p.name}`;
          return (
            <li key={p.tier} className={`relative flex flex-col rounded-3xl border p-6 ${gold ? "border-yellow-400/50 bg-gradient-to-b from-yellow-400/[0.08] to-ink-900 shadow-[0_30px_80px_-30px_rgba(250,204,21,0.35)]" : "border-line bg-ink-900"}`}>
              {gold ? <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-yellow-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-on-accent">Recommended</span> : null}
              <div className="flex items-center gap-2">
                <Icon className={`size-5 ${gold ? "text-yellow-500" : p.tier === "diamond" ? "text-cyan-300" : p.tier === "silver" ? "text-slate-300" : "text-violet-3"}`} aria-hidden="true" />
                <h2 className="text-lg font-semibold">{p.name}</h2>
                {isCurrent ? <span className="ml-auto rounded-full bg-z-green/15 px-2 py-0.5 text-[11px] font-medium text-z-green">Your plan</span> : null}
              </div>
              <p className="mt-1 text-[13px] text-muted [text-wrap:pretty] md:min-h-[40px]">{p.tagline}</p>
              <p className="mt-4 whitespace-nowrap">
                <span className="text-[2rem] font-semibold tracking-tight xl:text-[2.1rem]">{fmt(price)}</span>
                <span className="text-[13px] text-muted">{p.priceMonthly === 0 ? " forever" : interval === "month" ? " / month" : " / year"}</span>
              </p>
              <p className={`mt-1 text-[12.5px] text-z-green md:block md:h-5 ${perMonth ? "" : "hidden"}`}>{perMonth ? `${fmt(Math.round(perMonth * 100) / 100)}/mo · save ${saving}%` : ""}</p>
              <button type="button" onClick={() => choose(p.tier)} disabled={(isCurrent && !(prepaid && paymentsEnabled)) || pending}
                className={`mt-5 inline-flex h-11 items-center justify-center rounded-xl text-[14px] font-medium transition disabled:cursor-default disabled:opacity-60 ${gold ? "bg-yellow-400 text-on-accent hover:bg-yellow-300" : p.tier === "free" ? "border border-line-strong text-fg hover:bg-fg/[0.05]" : "bg-gradient-to-b from-violet-2 to-violet text-on-accent hover:brightness-110"}`}>
                {busy === p.tier ? "Opening checkout…" : cta}
              </button>
              <ul className="mt-6 space-y-2.5 text-[13.5px]">
                {p.highlights.map((h) => <li key={h} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" /><span className="text-fg-2">{h}</span></li>)}
              </ul>
            </li>
          );
        })}
      </ul>
      {!paymentsEnabled ? <p className="mt-6 text-center text-[13px] text-muted">Paid plans open soon. Everything in Free is available now.</p> : null}
      {testMode ? <p className="mt-6 text-center text-[13px] font-medium text-z-orange">Test mode: checkout is simulated and no real money moves.</p> : null}
      <p className="mt-3 text-center text-[12.5px] text-subtle">
        Prices in {currency}. {prepaid ? "Plans are prepaid for a month or a year and don’t renew automatically; we remind you before they end. Payment happens on the bank’s secure page; ZERLAY never sees card details." : "Cancel anytime."} You keep your XP, achievements and rewards. Paid plans never boost leaderboard XP. <Link href="/terms" className="underline">Terms</Link>
      </p>
    </div>
  );
}
