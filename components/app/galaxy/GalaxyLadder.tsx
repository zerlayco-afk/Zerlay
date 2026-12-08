"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Sparkles } from "lucide-react";
import {
  GALAXY_LADDER, PLAN_BONUS, checkUnlock, highestStep, requirementMet, stepCost,
  type GalaxyStepId, type LadderPrices, type PlanTier, type Requirement, type UnlockStats,
} from "@/lib/game/rewards";
import { unlockGalaxy } from "@/lib/actions/galaxy";
import { useFeedback } from "@/components/app/RewardProvider";
import type { T } from "@/lib/i18n/t";
import { Alert, Card, Pill, ProgressBar } from "@/components/app/ui";

export type LadderInitial = { owned: GalaxyStepId[]; stats: UnlockStats; prices: LadderPrices; tier: PlanTier };

function reqValue(r: Requirement, s: UnlockStats): [number, number] {
  switch (r.kind) {
    case "starter": return [s.starterCore ? 1 : 0, 1];
    case "hours": return [s.studyHours, r.n];
    case "streak": return [s.bestStreak, r.n];
    case "tests": return [s.practiceTests, r.n];
    case "legendary": return [s.legendaryOwned, r.n];
  }
}

/**
 * The galaxy ladder: each galaxy multiplies the points of every study session. The unlock button is
 * enabled only when the same rule the server uses (checkUnlock) passes; the server checks it again.
 */
export function GalaxyLadder({ t, initial, balance, fmt, onUnlocked, onOwned }: {
  t: T; initial: LadderInitial; balance: number; fmt: (n: number) => string; onUnlocked: (balance: number, multiplier: number) => void;
  onOwned?: (owned: GalaxyStepId[]) => void;
}) {
  const router = useRouter();
  const { reward: feedback } = useFeedback();
  const [owned, setOwned] = useState(initial.owned);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const top = highestStep(owned);
  const bonus = PLAN_BONUS[initial.tier] ?? 0;
  const total = Math.round(top.multiplier * (1 + bonus) * 100) / 100;

  async function unlock(id: GalaxyStepId) {
    setBusy(id); setError(null);
    const res = await unlockGalaxy(id);
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    const next = [...owned, id];
    setOwned(next);
    onOwned?.(next);
    onUnlocked(res.data.balance, res.data.multiplier);
    if (res.data.reward) feedback(res.data.reward);
    router.refresh();
  }

  return (
    <Card className="p-4 sm:p-5" aria-labelledby="ladder-title">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 basis-64 flex-1">
          <h2 id="ladder-title" className="font-display text-[19px] font-semibold tracking-tight">{t("ladder.title")}</h2>
          <p className="mt-1 max-w-xl text-[13px] text-muted">{t("ladder.subtitle")}</p>
        </div>
        <div className="rounded-xl border border-line-strong px-3 py-2 text-right" data-testid="multiplier">
          <p className="font-display text-[22px] font-semibold tabular-nums leading-none">×{total}</p>
          <p className="mt-1 text-[11.5px] text-muted">
            {t(`ladder.steps.${top.id}`)} ×{top.multiplier}{bonus > 0 ? " · " + t("ladder.planBonus", { plan: t(`ladder.plans.${initial.tier}`), pct: Math.round(bonus * 100) }) : ""}
          </p>
        </div>
      </header>

      {error ? <div className="mb-3"><Alert tone="error">{error}</Alert></div> : null}

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {GALAXY_LADDER.map((s, i) => {
          const have = s.id === "starter" || owned.includes(s.id);
          const active = s.id === top.id;
          const cost = stepCost(s, initial.prices);
          const c = checkUnlock(s.id, owned, initial.stats, balance, initial.prices);
          const prevMissing = !have && c.ok === false && c.reason === "previous";
          const [nebula, accent, tint] = s.theme;
          return (
            <li key={s.id} data-step={s.id}
              className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-3 ${active ? "border-[color:var(--acc)]" : "border-line"}`}
              style={{ ["--acc" as string]: accent, background: `radial-gradient(120% 90% at 85% 0%, ${accent}2e, transparent 65%)` }}>
              <div className="flex items-center gap-2.5">
                <span className="relative grid size-10 shrink-0 place-items-center rounded-full" style={{ background: `radial-gradient(circle at 35% 35%, ${tint}, ${accent} 45%, ${nebula} 100%)`, boxShadow: have ? `0 0 16px ${accent}88` : "none", opacity: have ? 1 : 0.55 }} aria-hidden="true">
                  {!have ? <Lock className="size-4 text-white/90" /> : null}
                </span>
                <p className="text-[11px] uppercase tracking-wide text-muted">{t("ladder.stepN", { n: i + 1 })}</p>
                <span className="ml-auto flex items-center gap-1.5 font-display text-[18px] font-semibold tabular-nums text-fg"><span className="size-2 rounded-full" style={{ background: accent }} aria-hidden="true" />×{s.multiplier}</span>
              </div>
              <h3 className="mt-2 font-medium leading-snug">{t(`ladder.steps.${s.id}`)}</h3>

              {s.requires.length ? (
                <ul className="mt-3 space-y-2 text-[12.5px]">
                  {s.requires.map((r) => {
                    const met = have || requirementMet(r, initial.stats);
                    const [v, n] = reqValue(r, initial.stats);
                    return (
                      <li key={r.kind}>
                        <div className="flex items-start gap-1.5">
                          {met ? <Check className="mt-0.5 size-3.5 shrink-0 text-z-green" aria-hidden="true" /> : <span className="mt-[5px] size-2 shrink-0 rounded-full border border-fg/40" aria-hidden="true" />}
                          <span className={met ? "text-fg-2" : "text-fg"}>{t(`ladder.req.${r.kind}`, { n: r.kind === "starter" ? 0 : (r as { n: number }).n })}</span>
                          {r.kind !== "starter" && !have ? <span className="ml-auto tabular-nums text-muted">{fmt(Math.min(v, n))}/{fmt(n)}</span> : null}
                        </div>
                        {r.kind !== "starter" && !have && !met ? <ProgressBar className="mt-1 h-1" value={(v / n) * 100} label={t(`ladder.req.${r.kind}`, { n })} /> : null}
                        <span className="sr-only">{met ? t("ladder.met") : t("ladder.notMet")}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-3 text-[12.5px] text-muted">{t("ladder.starterNote")}</p>}

              <div className="mt-auto pt-3">
                {have ? (
                  <Pill tone={active ? "violet" : "neutral"}>{active ? <><Sparkles className="size-3" aria-hidden="true" />{t("ladder.active")}</> : t("ladder.owned")}</Pill>
                ) : (
                  <>
                    <button type="button" onClick={() => unlock(s.id)} disabled={!c.ok || busy !== null}
                      className="w-full rounded-xl bg-[#ee8f4a] px-3 py-2 text-[13px] font-medium text-[#14100c] disabled:cursor-not-allowed disabled:bg-fg/[0.08] disabled:text-muted">
                      {busy === s.id ? t("ladder.unlocking") : t("ladder.unlock", { xp: fmt(cost) })}
                    </button>
                    {!c.ok ? (
                      <p className="mt-1.5 text-[11.5px] text-muted">
                        {prevMissing ? t("ladder.why.previous") : c.reason === "requirements" ? t("ladder.why.requirements") : c.reason === "not-enough-xp" ? t("ladder.why.xp", { xp: fmt(c.short ?? cost) }) : null}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[12px] text-muted">{t("ladder.fairNote")}</p>
    </Card>
  );
}
