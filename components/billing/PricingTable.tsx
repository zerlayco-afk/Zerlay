"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Sparkles, Crown, Gem, Medal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { startCheckout } from "@/lib/actions/billing";

export type PlanCard = { tier: "free" | "silver" | "gold" | "diamond"; name: string; tagline: string; priceMonthly: number; priceHalfYear: number; priceYearly: number; aiDaily: number; highlights: string[] };

const icons = { free: Sparkles, silver: Medal, gold: Crown, diamond: Gem } as const;

type Interval = "month" | "half_year" | "year";
const MONTHS: Record<Interval, number> = { month: 1, half_year: 6, year: 12 };

export function PricingTable({ plans, current, signedIn, paymentsEnabled, currency, prepaid, testMode, discountPct = 0, studentOffer = 0 }: { plans: PlanCard[]; current: string | null; signedIn: boolean; paymentsEnabled: boolean; currency: string; prepaid: boolean; testMode: boolean; discountPct?: number; studentOffer?: number }) {
  const t = useTranslations("pricingPage");
  const locale = useLocale();
  // Server (Node) and browsers disagree on Azerbaijani currency formatting, which breaks hydration; ru is stable.
  const fmt = (n: number) => new Intl.NumberFormat(locale === "ru" ? "ru" : "en", { style: "currency", currency, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  const [interval, setInterval] = useState<Interval>("year");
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
      else { setMsg({ tone: "info", text: t("requested") }); router.push("/app/billing?change=requested"); }
    });
  };

  return (
    <div>
      <div className="mb-8 flex justify-center">
        <div className="inline-flex items-center rounded-full border border-line-strong bg-fg/[0.03] p-1" role="group" aria-label={t("period")}>
          {(["month", "half_year", "year"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={interval === v} onClick={() => setInterval(v)} className={`rounded-full px-3 py-1.5 text-[13.5px] transition sm:px-4 ${interval === v ? "bg-fg text-ink-950" : "text-muted hover:text-fg"}`}>
              {v === "month" ? t("monthly") : v === "half_year" ? t("halfYear") : t("annual")}{v === "year" ? <span className={`ml-1.5 text-[11px] font-semibold max-sm:hidden ${interval === v ? "opacity-80" : "text-z-green"}`}>{t("saveUpTo")}</span> : null}
            </button>
          ))}
        </div>
      </div>
      {discountPct > 0 ? <p className="mx-auto mb-6 max-w-xl rounded-xl border border-z-green/30 bg-z-green/[0.07] px-4 py-3 text-center text-[13.5px]">{t("studentYou", { n: discountPct })}</p>
        : studentOffer > 0 ? <p className="mx-auto mb-6 max-w-xl text-center text-[13px] text-muted">{t("studentOffer", { n: studentOffer })}</p> : null}
      {msg ? <p role={msg.tone === "error" ? "alert" : "status"} className={`mx-auto mb-6 max-w-xl rounded-xl border px-4 py-3 text-center text-[13.5px] ${msg.tone === "error" ? "border-z-pink/30 bg-z-pink/[0.07]" : "border-violet/30 bg-violet/[0.07]"}`}>{msg.text}</p> : null}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const Icon = icons[p.tier];
          const gold = p.tier === "gold";
          const full = interval === "month" ? p.priceMonthly : interval === "half_year" ? p.priceHalfYear : p.priceYearly;
          // Same rounding as the server (whole qəpik/cents), so the shown price is the charged price.
          const price = discountPct > 0 ? Math.round(full * (100 - discountPct)) / 100 : full;
          const months = MONTHS[interval];
          const perMonth = months > 1 && price ? price / months : null;
          const saving = p.priceMonthly ? Math.round((1 - price / (p.priceMonthly * months)) * 100) : 0;
          const isCurrent = current === p.tier;
          const cta = isCurrent && prepaid && paymentsEnabled ? (interval === "month" ? t("addMonth") : interval === "half_year" ? t("addHalfYear") : t("addYear")) : isCurrent ? t("currentPlan") : !signedIn ? (p.tier === "free" ? t("startFree") : t("get", { plan: p.name })) : current && rank(p.tier) < rank(current) ? (p.tier === "free" ? t("manage") : t("switchTo", { plan: p.name })) : t("upgradeTo", { plan: p.name });
          return (
            <li key={p.tier} className={`relative flex flex-col rounded-3xl border p-6 ${gold ? "border-yellow-400/50 bg-gradient-to-b from-yellow-400/[0.08] to-ink-900 shadow-[0_30px_80px_-30px_rgba(250,204,21,0.35)]" : "border-line bg-ink-900"}`}>
              {gold ? <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-yellow-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#141019]">{t("recommended")}</span> : null}
              <div className="flex items-center gap-2">
                <Icon className={`size-5 ${gold ? "text-yellow-500" : p.tier === "diamond" ? "text-cyan-300" : p.tier === "silver" ? "text-slate-300" : "text-violet-3"}`} aria-hidden="true" />
                <h2 className="text-lg font-semibold">{p.name}</h2>
                {isCurrent ? <span className="ml-auto rounded-full bg-z-green/15 px-2 py-0.5 text-[11px] font-medium text-z-green">{t("yourPlan")}</span> : null}
              </div>
              <p className="mt-1 text-[13px] text-muted [text-wrap:pretty] md:min-h-[40px]">{p.tagline}</p>
              <p className="mt-4 whitespace-nowrap">
                {price !== full ? <s className="block text-[13px] leading-5 text-subtle" aria-label={t("was", { price: fmt(full) })}>{fmt(full)}</s> : discountPct > 0 ? <span className="block h-5" aria-hidden="true" /> : null}
                <span className="text-[2rem] font-semibold tracking-tight xl:text-[2.1rem]">{fmt(price)}</span>
                <span className="text-[13px] text-muted">{p.priceMonthly === 0 ? t("forever") : interval === "month" ? t("perMonth") : interval === "half_year" ? t("perHalfYear") : t("perYear")}</span>
              </p>
              <p className={`mt-1 text-[12.5px] text-z-green md:block md:h-5 ${perMonth ? "" : "hidden"}`}>{perMonth ? (saving > 0 ? t("monthlyEquiv", { price: fmt(Math.round(perMonth * 100) / 100), n: saving }) : t("monthlyOnly", { price: fmt(Math.round(perMonth * 100) / 100) })) : ""}</p>
              <button type="button" onClick={() => choose(p.tier)} disabled={(isCurrent && !(prepaid && paymentsEnabled)) || pending}
                className={`mt-5 inline-flex h-11 items-center justify-center rounded-xl text-[14px] font-medium transition disabled:cursor-default disabled:opacity-60 ${gold ? "bg-yellow-400 text-[#141019] hover:bg-yellow-300" : p.tier === "free" ? "border border-line-strong text-fg hover:bg-fg/[0.05]" : "bg-gradient-to-b from-violet-2 to-violet text-on-accent hover:brightness-110"}`}>
                {busy === p.tier ? t("opening") : cta}
              </button>
              <ul className="mt-6 space-y-2.5 text-[13.5px]">
                {p.highlights.map((h) => <li key={h} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" /><span className="text-fg-2">{h}</span></li>)}
              </ul>
            </li>
          );
        })}
      </ul>
      {!paymentsEnabled ? <p className="mt-6 text-center text-[13px] text-muted">{t("soonPaid")}</p> : null}
      {testMode ? <p className="mt-6 text-center text-[13px] font-medium text-z-orange">{t("testMode")}</p> : null}
      <p className="mt-3 text-center text-[12.5px] text-subtle">
        {t("pricesIn", { currency })} {prepaid ? t("prepaidNote") : t("cancelAnytime")} {t("keepNote")} <Link href="/terms" className="underline">{t("terms")}</Link>
      </p>
    </div>
  );
}
