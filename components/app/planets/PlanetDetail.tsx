"use client";

import { numberFormat } from "@/lib/i18n/locale";
import { useMemo } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ChevronLeft, ChevronRight, Coins, Lock, Orbit, Sparkles, Zap } from "lucide-react";
import { PLANETS, planetBonusPct, type PlanetBody } from "@/lib/game/planets";
import { RARITY_COLOR } from "@/lib/game/galaxy-items";
import { Alert } from "@/components/app/ui";
import { PlanetGlobe } from "./PlanetGlobe";
import { usePlanetBuy } from "./usePlanetBuy";

export function PlanetDetail({ id, balance: startBalance, owned: startOwned, price }: { id: string; balance: number; owned: boolean; price: number }) {
  const t = useTranslations("planets");
  const locale = useLocale();
  const body = PLANETS.find((p) => p.id === id)!;
  const { balance, owned, busy, error, justBought, buy } = usePlanetBuy(startBalance, startOwned ? [id] : []);
  const have = owned.has(id);
  const color = RARITY_COLOR[body.rarity];
  const name = t(`bodies.${id}.name`);
  const facts = useMemo(() => formatFacts(body, locale, t), [body, locale, t]);
  const list = t.raw(`bodies.${id}.facts`) as string[];
  const i = PLANETS.findIndex((p) => p.id === id);
  const prev = PLANETS[i - 1], next = PLANETS[i + 1];
  const short = price - balance;
  const n = numberFormat(locale);

  return (
    <article className="mx-auto max-w-6xl" aria-labelledby="planet-name">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/app/planets" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden="true" />{t("back")}</Link>
        <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px]">
          <span className="text-muted">{t("balance")}</span>
          <span className="flex items-center gap-1 font-semibold tabular-nums" data-testid="planet-balance" aria-live="polite"><Coins className="size-3.5 text-[#d9a22f]" aria-hidden="true" />{n.format(balance)}</span>
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="planet-hero relative overflow-hidden rounded-3xl border border-line bg-[#07060c] p-4 sm:p-8" aria-label={name}
          style={{ ["--rc" as string]: color }}>
          <div className={`relative z-10 mx-auto max-w-[520px] ${justBought === id ? "planet-acquired-globe" : ""}`}>
            <PlanetGlobe body={body} />
          </div>
          <p className="relative z-10 mt-2 text-center text-[12px] text-[#b8ab9c]">{t("drag")}</p>
        </section>

        <div className="flex flex-col gap-4">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium" style={{ borderColor: `${color}66` }}>
                <span className="size-2 rounded-full" style={{ background: color }} aria-hidden="true" />
                <span data-testid="planet-rarity">{t(`rarity.${body.rarity}`)}</span>
              </span>
              <span className="text-muted">{t(`type.${body.type}`)}</span>
            </p>
            <h1 id="planet-name" className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight sm:text-[42px]">{name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-[14px] text-fg-2" data-testid="planet-position"><Orbit className="size-4 text-muted" aria-hidden="true" />{t(`bodies.${id}.position`)}</p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-4" data-testid="planet-buy">
            <div className="mb-3.5 flex items-start gap-2.5 border-b border-line pb-3.5" data-testid="planet-bonus">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet/12 text-violet-3"><Zap className="size-4" aria-hidden="true" /></span>
              <p className="min-w-0 text-[13px] leading-snug text-fg-2">
                <span className="block text-[14px] font-semibold text-fg">{t("bonusTitle")}: +{n.format(planetBonusPct(body))}%</span>
                {t("bonusLong", { pct: n.format(planetBonusPct(body)) })}
              </p>
            </div>
            {have ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[14px] font-medium"><Sparkles className="size-4 text-[#d9a22f]" aria-hidden="true" />{t("owned")}</p>
                <Link href="/app/galaxy#arrange" className="inline-flex h-9 items-center rounded-xl border border-line px-3.5 text-[13px] font-medium hover:bg-fg/[0.05]">{t("place")}</Link>
              </div>
            ) : (
              <>
                <button type="button" onClick={() => buy(id)} disabled={busy !== null || short > 0}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet text-[14.5px] font-semibold text-on-accent transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:bg-fg/[0.07] disabled:text-fg-2 disabled:hover:brightness-100">
                  {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" /> : short > 0 ? <Lock className="size-4" aria-hidden="true" /> : <Coins className="size-4" aria-hidden="true" />}
                  {busy ? t("buying") : t("buy", { n: n.format(price) })}
                </button>
                {short > 0 ? <p className="mt-2 text-center text-[12.5px] text-muted">{t("need", { n: n.format(short) })}</p> : null}
              </>
            )}
            {error ? <div className="mt-3"><Alert tone="error">{error.text}</Alert></div> : null}
          </div>

          <section aria-labelledby="ov-h">
            <h2 id="ov-h" className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{t("overview")}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-fg" data-testid="planet-overview">{t(`bodies.${id}.overview`)}</p>
          </section>
        </div>
      </div>

      <section className="mt-6" aria-labelledby="facts-h">
        <h2 id="facts-h" className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{t("facts")}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="planet-facts">
          {facts.map((f) => (
            <div key={f.k} className={`rounded-2xl border border-line bg-surface p-3.5 ${f.k === "atmosphere" ? "col-span-2 sm:col-span-1 lg:col-span-2" : ""}`}>
              <dt className="text-[12px] text-muted">{t(`f.${f.k}`)}</dt>
              <dd className="mt-1 text-[15px] font-semibold leading-snug tabular-nums">{f.v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-surface p-5 sm:p-6" aria-labelledby="uniq-h">
        <h2 id="uniq-h" className="font-display text-[20px] font-semibold tracking-tight">{t("unique")}</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2" data-testid="planet-unique">
          {list.map((f, k) => (
            <li key={k} className="flex gap-3 rounded-2xl bg-fg/[0.03] p-3.5 text-[14px] leading-relaxed">
              <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-[#141019]" style={{ background: color }} aria-hidden="true">{k + 1}</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </section>

      <nav className="mt-6 grid grid-cols-2 gap-3" aria-label={t("back")}>
        {prev ? (
          <Link href={`/app/planets/${prev.id}`} className="flex items-center gap-2 rounded-2xl border border-line p-3.5 text-[14px] hover:bg-fg/[0.04]">
            <ChevronLeft className="size-4 shrink-0 text-muted" aria-hidden="true" /><span className="min-w-0"><span className="block text-[11.5px] text-muted">#{prev.order}</span>{t(`bodies.${prev.id}.name`)}</span>
          </Link>
        ) : <span />}
        {next ? (
          <Link href={`/app/planets/${next.id}`} className="flex items-center justify-end gap-2 rounded-2xl border border-line p-3.5 text-right text-[14px] hover:bg-fg/[0.04]">
            <span className="min-w-0"><span className="block text-[11.5px] text-muted">#{next.order}</span>{t(`bodies.${next.id}.name`)}</span><ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        ) : <span />}
      </nav>
    </article>
  );
}

type TT = ReturnType<typeof useTranslations<"planets">>;

export function formatFacts(body: PlanetBody, locale: string, t: TT): { k: string; v: string }[] {
  const f = body.facts;
  const num = (v: number, o: Intl.NumberFormatOptions = {}) => numberFormat(locale, o).format(v);
  const hours = Math.abs(f.rotationHours);
  let day = hours < 48 ? t("u.hours", { n: num(hours, { maximumFractionDigits: 1 }) }) : t("u.days", { n: num(hours / 24, { maximumFractionDigits: hours / 24 < 10 ? 1 : 0 }) });
  if (f.rotationHours < 0) day = t("u.retro", { v: day });
  const yearDays = f.yearDays;
  const year = yearDays < 1000 ? t("u.days", { n: num(yearDays, { maximumFractionDigits: 1 }) }) : t("u.years", { n: num(yearDays / 365.25, { maximumFractionDigits: yearDays / 365.25 < 100 ? 1 : 0 }) });
  return [
    { k: "diameter", v: t("u.km", { n: num(f.diameterKm) }) },
    { k: "mass", v: t("u.earth", { n: num(f.massEarth, f.massEarth < 1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 1 }) }) },
    { k: "distance", v: t("u.au", { n: num(f.distanceAu, { maximumFractionDigits: 2 }) }) },
    { k: "day", v: day },
    { k: "year", v: year },
    { k: "temp", v: t("u.celsius", { n: num(f.tempC, { signDisplay: "exceptZero" }).replace(/^-/, "−") }) },
    { k: "moons", v: num(f.moons) },
    { k: "gravity", v: t("u.gravity", { n: num(f.gravity, { maximumFractionDigits: 2 }) }) },
    { k: "atmosphere", v: t(`bodies.${body.id}.atmosphere`) },
  ];
}
