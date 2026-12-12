"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { PLANETS, planetBonus, planetBonusPct, type PlanetBody } from "@/lib/game/planets";
import type { T } from "@/lib/i18n/t";
import { PlanetSprite } from "./PlanetSprite";

/**
 * The user's Solar System on the galaxy page: the Sun in the middle and the 13 bodies on their orbits,
 * in real order from the Sun. Owned bodies glow, the rest are dim silhouettes. Every body is a link to
 * its page in the Planet Store. Orbits are spaced evenly (real distances would push Eris off screen).
 */

/** Orbit radius as a share of the outer orbit (1 = Eris). */
const orbit = (order: number) => 0.17 + ((order - 1) / (PLANETS.length - 1)) * 0.83;
/** Fixed angle per body (golden angle), so neighbours never line up. */
const angle = (order: number) => ((order * 137.508 + 200) % 360) * (Math.PI / 180);
/** Size on a 900 px wide map: giants are bigger, dwarf planets smaller. */
const BASE: Record<string, number> = {
  "sol-mercury": 22, "sol-venus": 28, "sol-earth": 29, "sol-mars": 24, "sol-ceres": 17,
  "sol-jupiter": 46, "sol-saturn": 52, "sol-uranus": 36, "sol-neptune": 35,
  "sol-pluto": 18, "sol-haumea": 20, "sol-makemake": 18, "sol-eris": 19,
};

export function SolarSystem({ t, ownedIds, prices, fmt }: {
  t: T; ownedIds: readonly string[]; prices: Record<string, number>; fmt: (n: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.75);
  const [hot, setHot] = useState<string | null>(null);
  const owned = new Set(ownedIds);
  const total = Math.round(planetBonus(ownedIds) * 1000) / 10;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1.15, Math.max(0.62, el.clientWidth / 900)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const label = (b: PlanetBody) => {
    const name = t(`items.${b.id}.name`);
    const pct = fmt(planetBonusPct(b));
    return owned.has(b.id) ? t("solar.linkOwned", { name, pct }) : t("solar.linkMissing", { name, pct, price: fmt(prices[b.id] ?? b.price) });
  };

  return (
    <section aria-labelledby="solar-title" data-testid="solar-system" className="overflow-hidden rounded-2xl border border-line bg-[#07060b] text-[#f3ece4]">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 pb-0 sm:p-5 sm:pb-0">
        <div className="min-w-0">
          <h2 id="solar-title" className="text-[15px] font-semibold">{t("solar.title")}</h2>
          <p className="mt-1 max-w-[52ch] text-[13px] leading-snug text-[#c9bdb0]">{t("solar.sub")}</p>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 sm:w-auto sm:flex-col sm:items-end">
          <p data-testid="solar-total" className="rounded-full bg-[#ffb35c]/15 px-3 py-1 text-[13px] font-semibold tabular-nums text-[#ffc985] shadow-[inset_0_0_0_1px_rgba(255,179,92,0.35)]">
            {total > 0 ? t("solar.total", { pct: fmt(total) }) : t("solar.none")}
          </p>
          <Link href="/app/planets" className="inline-flex items-center gap-1 text-[12.5px] text-[#c9bdb0] underline-offset-2 hover:text-white hover:underline">
            {t("solar.store")} <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div ref={box} className="solar-map relative mx-auto aspect-square w-full sm:aspect-[2.1/1]">
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {PLANETS.map((b) => (
            <ellipse key={b.id} cx="50" cy="50" rx={orbit(b.order) * 44} ry={orbit(b.order) * 44} fill="none"
              stroke={owned.has(b.id) ? "rgba(255,201,133,0.42)" : "rgba(255,255,255,0.09)"} strokeWidth="1"
              strokeDasharray={owned.has(b.id) ? undefined : "3 4"} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <span aria-hidden="true" className="solar-sun absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ width: 58 * scale + 10, height: 58 * scale + 10 }} />
        <ol className="absolute inset-0 m-0 list-none p-0">
          {PLANETS.map((b) => {
            const r = orbit(b.order), a = angle(b.order), have = owned.has(b.id);
            const size = Math.round(BASE[b.id] * scale);
            return (
              <li key={b.id} className="absolute -translate-x-1/2 -translate-y-1/2" data-solar={b.id} data-owned={have ? "1" : "0"}
                style={{ left: `${50 + Math.cos(a) * r * 44}%`, top: `${50 + Math.sin(a) * r * 44}%`, zIndex: hot === b.id ? 3 : 1 }}>
                <Link href={`/app/planets/${b.id}`} aria-label={label(b)}
                  onMouseEnter={() => setHot(b.id)} onMouseLeave={() => setHot((h) => (h === b.id ? null : h))}
                  onFocus={() => setHot(b.id)} onBlur={() => setHot((h) => (h === b.id ? null : h))}
                  className={`group relative grid min-h-8 min-w-8 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#ffc985] ${have ? "solar-owned" : ""}`}>
                  <PlanetSprite body={b} size={size} spinning={hot === b.id} dim={!have} />
                  <span aria-hidden="true"
                    className={`pointer-events-none absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap rounded-full px-1.5 py-px text-[10.5px] font-medium leading-4 tabular-nums transition-opacity ${hot === b.id ? "bg-black/80 text-white opacity-100" : have ? "text-[#ffc985] opacity-100 max-sm:opacity-0" : "text-[#9d9187] opacity-0 sm:opacity-70"}`}>
                    {hot === b.id ? `${t(`items.${b.id}.name`)} · +${fmt(planetBonusPct(b))}%` : `+${fmt(planetBonusPct(b))}%`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex items-center gap-2 px-4 pb-4 text-[11.5px] text-[#c9bdb0] sm:px-5 sm:pb-5" aria-hidden="true">
        <span className="whitespace-nowrap">{t("solar.near", { pct: fmt(planetBonusPct(PLANETS[0])) })}</span>
        <span className="h-1 flex-1 rounded-full bg-gradient-to-r from-[#ffb35c] via-[#ffb35c]/40 to-white/10" />
        <span className="whitespace-nowrap">{t("solar.far", { pct: fmt(planetBonusPct(PLANETS[PLANETS.length - 1])) })}</span>
      </div>
      <p className="sr-only">{t("solar.scale", { near: fmt(planetBonusPct(PLANETS[0])), far: fmt(planetBonusPct(PLANETS[PLANETS.length - 1])) })}</p>
    </section>
  );
}
