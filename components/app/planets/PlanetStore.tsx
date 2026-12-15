"use client";

import { numberFormat } from "@/lib/i18n/locale";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Check, Coins, Lock, Orbit, Sparkles, Zap } from "lucide-react";
import { PLANETS, planetBonus, planetBonusPct, type PlanetBody } from "@/lib/game/planets";
import { RARITIES, RARITY_COLOR, RARITY_ORDER, type Rarity } from "@/lib/game/galaxy-items";
import { Alert } from "@/components/app/ui";
import { PlanetSprite } from "./PlanetSprite";
import { usePlanetBuy } from "./usePlanetBuy";

type Tab = "store" | "collection";

export type PlanetStoreProps = { balance: number; owned: string[]; prices: Record<string, number>; initialTab?: string };

export function PlanetStore({ balance: startBalance, owned: startOwned, prices, initialTab }: PlanetStoreProps) {
  const t = useTranslations("planets");
  const locale = useLocale();
  const fmt = useMemo(() => numberFormat(locale), [locale]);
  const { balance, owned, busy, error, justBought, buy } = usePlanetBuy(startBalance, startOwned);
  const [tab, setTab] = useState<Tab>(initialTab === "collection" ? "collection" : "store");
  const [filter, setFilter] = useState<Rarity | "all">("all");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const priceOf = (p: PlanetBody) => prices[p.id] ?? p.price;
  const ownedCount = PLANETS.filter((p) => owned.has(p.id)).length;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "collection") url.searchParams.set("tab", "collection"); else url.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", url);
  }, [tab]);

  const TABS: Tab[] = ["store", "collection"];
  function onTabKey(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (i + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    setTab(TABS[n]);
    tabRefs.current[n]?.focus();
  }

  const shown = PLANETS.filter((p) => filter === "all" || p.rarity === filter);
  const cheapest = Math.min(...PLANETS.map(priceOf));

  return (
    <div className="mx-auto max-w-6xl">
      {/* Mission console */}
      <section className="planet-hero relative overflow-hidden rounded-3xl border border-line bg-[#07060c] px-5 py-6 text-[#f3e9dc] sm:px-8 sm:py-8" aria-labelledby="planet-title">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0 max-w-xl">
            <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.14em] text-[#b8ab9c]"><Orbit className="size-3.5" aria-hidden="true" /> ZERLAY · {t("hero")}</p>
            <h1 id="planet-title" className="mt-2 font-display text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">{t("title")}</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#d9cdbf]">{t("subtitle")}</p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[260px]">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
              <span className="text-[12.5px] text-[#b8ab9c]">{t("balance")}</span>
              <span className="flex items-center gap-1.5 font-display text-[22px] font-semibold tabular-nums" data-testid="planet-balance" aria-live="polite">
                <Coins className="size-4.5 text-[#f5c451]" aria-hidden="true" />{fmt.format(balance)}
              </span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
              <p className="flex justify-between text-[12.5px] text-[#b8ab9c]"><span>{t("tabs.collection")}</span><span className="tabular-nums text-[#f3e9dc]" data-testid="planet-progress">{t("discovered", { owned: ownedCount, total: PLANETS.length })}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={PLANETS.length} aria-valuenow={ownedCount} aria-label={t("tabs.collection")}>
                <div className="h-full rounded-full bg-gradient-to-r from-violet to-z-cyan transition-[width] duration-700" style={{ width: `${(ownedCount / PLANETS.length) * 100}%` }} />
              </div>
            </div>
          </div>
        </div>
        <p className="relative z-10 mt-4 flex items-center gap-1.5 text-[13px] font-medium text-[#ffc985]" data-testid="planet-bonus-total">
          <Zap className="size-3.5" aria-hidden="true" />{t("bonusTotal", { pct: fmt.format(Math.round(planetBonus([...owned]) * 1000) / 10) })}
        </p>
        <p className="relative z-10 mt-1.5 max-w-2xl text-[12.5px] text-[#b8ab9c]">{t("pointsNote")}</p>
      </section>

      <div role="tablist" aria-label={t("title")} className="mt-5 flex gap-1 rounded-full border border-line bg-surface p-1 sm:inline-flex">
        {TABS.map((k, i) => (
          <button key={k} ref={(el) => { tabRefs.current[i] = el; }} role="tab" id={`ptab-${k}`} aria-selected={tab === k} aria-controls={`ppanel-${k}`} tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)} onKeyDown={(e) => onTabKey(e, i)}
            className={`h-9 flex-1 rounded-full px-5 text-[13.5px] font-medium transition-colors sm:flex-none ${tab === k ? "bg-fg/[0.09] text-fg shadow-[inset_0_0_0_1px_var(--color-line)]" : "text-muted hover:text-fg"}`}>
            {t(`tabs.${k}`)}{k === "collection" ? ` · ${ownedCount}` : ""}
          </button>
        ))}
      </div>

      {tab === "store" ? (
        <section id="ppanel-store" role="tabpanel" aria-labelledby="ptab-store" className="mt-4">
          <h2 className="sr-only">{t("tabs.store")}</h2>
          <div role="group" aria-label={t("filter")} className="mb-4 flex flex-wrap gap-1.5">
            {(["all", ...RARITIES] as const).map((r) => (
              <button key={r} type="button" aria-pressed={filter === r} onClick={() => setFilter(r)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors ${filter === r ? "border-fg/30 bg-fg/[0.07] text-fg" : "border-line text-muted hover:text-fg"}`}>
                {r !== "all" ? <span className="size-2 rounded-full" style={{ background: RARITY_COLOR[r] }} aria-hidden="true" /> : null}
                {r === "all" ? t("all") : t(`rarity.${r}`)}
              </button>
            ))}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <StoreCard key={p.id} body={p} price={priceOf(p)} balance={balance} owned={owned.has(p.id)} busy={busy} fmt={fmt}
                error={error?.id === p.id ? error.text : null} celebrate={justBought === p.id} onBuy={() => buy(p.id)} />
            ))}
          </ul>
        </section>
      ) : (
        <section id="ppanel-collection" role="tabpanel" aria-labelledby="ptab-collection" className="mt-4">
          <h2 className="sr-only">{t("tabs.collection")}</h2>
          <Collection owned={owned} cheapest={cheapest} fmt={fmt} onStore={() => { setTab("store"); tabRefs.current[0]?.focus(); }} />
        </section>
      )}
    </div>
  );
}

function StoreCard({ body, price, balance, owned, busy, error, celebrate, onBuy, fmt }: {
  body: PlanetBody; price: number; balance: number; owned: boolean; busy: string | null; error: string | null; celebrate: boolean;
  onBuy: () => void; fmt: { format: (n: number) => string };
}) {
  const t = useTranslations("planets");
  const [hover, setHover] = useState(false);
  const color = RARITY_COLOR[body.rarity];
  const short = price - balance;
  const name = t(`bodies.${body.id}.name`);
  return (
    <li data-planet={body.id} data-owned={owned} data-rarity={body.rarity}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      className={`planet-card group relative flex flex-col overflow-hidden rounded-3xl border bg-[#0b0a10] text-[#f3e9dc] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 ${celebrate ? "planet-acquired" : ""}`}
      style={{ borderColor: `${color}${owned ? "88" : "33"}`, ["--rc" as string]: color }}>
      <Link href={`/app/planets/${body.id}`} aria-label={t("details", { name })}
        className="relative grid place-items-center px-4 pb-2 pt-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f5c451]"
        style={{ background: `radial-gradient(120% 80% at 50% 35%, ${color}24, transparent 65%)` }}>
        <span className="planet-stars" aria-hidden="true" />
        <PlanetSprite body={body} size={148} spinning={hover} className="relative drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)] transition-transform duration-500 group-hover:scale-[1.04]" />
        <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] font-medium backdrop-blur" style={{ color }}>
          <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden="true" />{t(`rarity.${body.rarity}`)}
        </span>
        <span className="absolute bottom-2 right-3 flex items-center gap-1 rounded-full border border-[#ffb35c]/30 bg-black/50 px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#ffc985] backdrop-blur" data-bonus>
          <Zap className="size-3" aria-hidden="true" />{t("bonus", { pct: fmt.format(planetBonusPct(body)) })}
        </span>
        {owned ? (
          <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-z-green/90 px-2.5 py-1 text-[11px] font-semibold text-[#06140c]"><Check className="size-3" aria-hidden="true" />{t("ownedShort")}</span>
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-[19px] font-semibold tracking-tight">{name}</h3>
          <span className="shrink-0 text-[11.5px] text-[#b8ab9c]">{t(`type.${body.type}`)}</span>
        </div>
        <p className="mt-0.5 text-[12px] text-[#b8ab9c]">{t(`bodies.${body.id}.position`)}</p>
        <p className="mt-2 text-[13px] leading-snug text-[#d9cdbf]">{t(`bodies.${body.id}.short`)}</p>
        <div className="mt-auto pt-4">
          {owned ? (
            <Link href={`/app/planets/${body.id}`} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 text-[13.5px] font-medium text-[#f3e9dc] hover:bg-white/[0.06]">
              <Sparkles className="size-4 text-[#f5c451]" aria-hidden="true" />{t("owned")}
            </Link>
          ) : (
            <>
              <button type="button" onClick={onBuy} disabled={busy !== null || short > 0} aria-describedby={short > 0 ? `need-${body.id}` : undefined}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-violet text-[13.5px] font-semibold text-on-accent transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/[0.07] disabled:text-[#c9bdb0] disabled:hover:brightness-100">
                {busy === body.id ? <span className="size-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" /> : short > 0 ? <Lock className="size-3.5" aria-hidden="true" /> : <Coins className="size-3.5" aria-hidden="true" />}
                {busy === body.id ? t("buying") : t("buy", { n: fmt.format(price) })}
              </button>
              {short > 0 ? <p id={`need-${body.id}`} className="mt-1.5 text-center text-[12px] text-[#b8ab9c]">{t("need", { n: fmt.format(short) })}</p> : null}
            </>
          )}
          {error ? <div className="mt-2"><Alert tone="error">{error}</Alert></div> : null}
        </div>
      </div>
    </li>
  );
}

function Collection({ owned, cheapest, fmt, onStore }: { owned: Set<string>; cheapest: number; fmt: { format: (n: number) => string }; onStore: () => void }) {
  const t = useTranslations("planets");
  const mine = PLANETS.filter((p) => owned.has(p.id)).sort((a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || a.order - b.order);
  const rest = PLANETS.filter((p) => !owned.has(p.id));
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-line bg-[#0b0a10] p-4 text-[#f3e9dc] sm:p-6">
        <h3 className="flex items-center gap-2 font-display text-[18px] font-semibold"><Sparkles className="size-4 text-[#f5c451]" aria-hidden="true" />{t("ownedHeading")}</h3>
        {mine.length === 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3" data-testid="collection-empty">
            <p className="text-[13.5px] text-[#d9cdbf]">{t("emptyCollection", { n: fmt.format(cheapest) })}</p>
            <button type="button" onClick={onStore} className="h-9 rounded-xl bg-violet px-4 text-[13.5px] font-semibold text-on-accent hover:brightness-110">{t("goStore")}</button>
          </div>
        ) : (
          <>
            {rest.length === 0 ? <p className="mt-2 text-[13.5px] text-[#f5c451]">{t("allOwned")}</p> : null}
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {mine.map((p) => <Trophy key={p.id} body={p} have />)}
            </ul>
          </>
        )}
      </div>
      {rest.length ? (
        <div className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
          <h3 className="font-display text-[18px] font-semibold">{t("available")}</h3>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {rest.map((p) => <Trophy key={p.id} body={p} have={false} />)}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Trophy({ body, have }: { body: PlanetBody; have: boolean }) {
  const t = useTranslations("planets");
  const [hover, setHover] = useState(false);
  const color = RARITY_COLOR[body.rarity];
  const name = t(`bodies.${body.id}.name`);
  return (
    <li data-collected={body.id} data-have={have}>
      <Link href={`/app/planets/${body.id}`} aria-label={t("details", { name })}
        onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}
        className={`flex h-full flex-col items-center rounded-2xl border p-3 text-center transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5c451] ${have ? "bg-[#0b0a10] text-[#f3e9dc]" : "border-line bg-bg text-fg"}`}
        style={have ? { borderColor: `${color}66`, boxShadow: `0 0 0 1px ${color}22, 0 8px 30px -12px ${color}88` } : undefined}>
        <PlanetSprite body={body} size={96} spinning={have && hover} dim={!have} />
        <span className="mt-2 text-[13.5px] font-medium leading-tight">{name}</span>
        <span className="mt-1 flex items-center gap-1 text-[11px]" style={have ? { color } : undefined}>
          <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden="true" />
          <span className={have ? "" : "text-muted"}>{t(`rarity.${body.rarity}`)}</span>
        </span>
        {!have ? <span className="mt-0.5 text-[11px] text-muted">{t("notDiscovered")}</span> : null}
      </Link>
    </li>
  );
}
