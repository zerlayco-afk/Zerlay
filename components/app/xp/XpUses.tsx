"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Snowflake, Target, Check, ShieldCheck, ShieldAlert } from "lucide-react";
import { Button, Card, ProgressBar } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { buyStreakFreeze, placeFocusBet } from "@/lib/actions/xpuses";

type Bet = { stake: number; target: number; status: string; done: number } | null;
type Rules = { freezePrice: number; freezeMax: number; betMinStake: number; betMaxStake: number; betMinTarget: number; betMaxTarget: number };

const STAKES = [50, 100, 200, 300];
const TARGETS = [3, 5, 7, 10];

/** Ways to use XP besides the store: protect a streak, or bet XP on this week's focus. */
export function XpUses({ balance, freezes, streak, bet, rules }: { balance: number; freezes: number; streak: number; bet: Bet; rules: Rules }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const t = useTranslations("xp");
  const [pending, start] = useTransition();
  const stakes = STAKES.filter((s) => s >= rules.betMinStake && s <= rules.betMaxStake);
  const targets = TARGETS.filter((n) => n >= rules.betMinTarget && n <= rules.betMaxTarget);
  const [stake, setStake] = useState(stakes[1] ?? stakes[0] ?? rules.betMinStake);
  const [target, setTarget] = useState(targets[1] ?? targets[0] ?? rules.betMinTarget);

  const buy = () => start(async () => {
    const r = await buyStreakFreeze();
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", t("bought", { n: r.data.freezes }));
    router.refresh();
  });
  const bid = () => start(async () => {
    const r = await placeFocusBet({ stake, target });
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", t("placed", { target, win: stake * 2 }));
    router.refresh();
  });

  return (
    <section className="mt-8" aria-labelledby="spend">
      <h2 id="spend" className="mb-3 text-[15px] font-semibold">{t("use")}</h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="flex flex-col p-5" aria-labelledby="freeze-t">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-z-blue/12 text-z-blue"><Snowflake className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h3 id="freeze-t" className="text-[14.5px] font-semibold">{t("freeze")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">{streak > 0 ? t("freezeBodyN", { n: streak }) : t("freezeBody")}</p>
            </div>
          </div>
          <div className="mb-4 mt-4 flex items-center gap-1.5" aria-label={t("hold", { n: freezes, max: rules.freezeMax })}>
            {Array.from({ length: rules.freezeMax }, (_, i) => (
              <span key={i} className={`grid size-8 place-items-center rounded-lg border ${i < freezes ? "border-z-blue/40 bg-z-blue/12 text-z-blue" : "border-dashed border-line-strong text-subtle"}`}><Snowflake className="size-4" aria-hidden="true" /></span>
            ))}
            <span className="ml-1.5 text-[12.5px] tabular-nums text-muted">{t("held", { n: freezes, max: rules.freezeMax })}</span>
          </div>
          <p className={`mb-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px] ${freezes ? "bg-z-blue/[0.07] text-fg-2" : "bg-fg/[0.03] text-muted"}`}>
            {freezes ? <ShieldCheck className="mt-px size-4 shrink-0 text-z-blue" aria-hidden="true" /> : <ShieldAlert className="mt-px size-4 shrink-0 text-subtle" aria-hidden="true" />}
            {freezes ? t("protected", { n: freezes }) : t("unprotected")}
          </p>
          <p className="mb-4 text-[12.5px] text-muted">{t("holdMax", { max: rules.freezeMax })}</p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-[13px] text-muted">{t.rich("each", { xp: rules.freezePrice, b: (c) => <span className="font-semibold tabular-nums text-fg">{c}</span> })}</span>
            <Button onClick={buy} loading={pending} disabled={freezes >= rules.freezeMax || balance < rules.freezePrice}>
              {freezes >= rules.freezeMax ? t("stocked") : balance < rules.freezePrice ? t("need", { n: rules.freezePrice - balance }) : t("buy")}
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col p-5" aria-labelledby="bet-t">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet/12 text-violet-3"><Target className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h3 id="bet-t" className="text-[14.5px] font-semibold">{t("bet")}</h3>
              <p className="mt-0.5 text-[13px] text-muted">{t("betBody")}</p>
            </div>
          </div>
          {bet ? (
            <div className="mt-auto pt-4">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-fg-2">{bet.status === "won" ? <span className="inline-flex items-center gap-1 text-z-green"><Check className="size-4" />{t("won")}</span> : bet.status === "lost" ? t("lost") : t("ofSessions", { done: bet.done, target: bet.target })}</span>
                <span className="tabular-nums text-muted">{t("staked", { stake: bet.stake, win: bet.stake * 2 })}</span>
              </div>
              <ProgressBar value={Math.min(100, (bet.done / bet.target) * 100)} className="mt-2" tone={bet.status === "won" ? "green" : "violet"} label={t("betProgress")} />
              <p className="mt-2 text-[12.5px] text-muted">{bet.status === "active" ? t("activeNote") : t("newBet")}</p>
            </div>
          ) : (
            <div className="mt-auto space-y-3 pt-5">
              <fieldset>
                <legend className="mb-1.5 text-[12px] text-muted">{t("sessionsWeek")}</legend>
                <div className="grid grid-cols-4 gap-1.5">{targets.map((n) => <button key={n} type="button" aria-pressed={target === n} onClick={() => setTarget(n)} className={`h-9 rounded-lg border text-[13px] tabular-nums ${target === n ? "border-violet/50 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{n}</button>)}</div>
              </fieldset>
              <fieldset>
                <legend className="mb-1.5 text-[12px] text-muted">{t("stake")}</legend>
                <div className="grid grid-cols-4 gap-1.5">{stakes.map((s) => <button key={s} type="button" aria-pressed={stake === s} onClick={() => setStake(s)} disabled={balance < s} title={balance < s ? t("needTitle", { n: s - balance }) : undefined} className={`h-9 rounded-lg border text-[13px] tabular-nums disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-50 ${stake === s ? "border-violet/50 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{s} XP</button>)}</div>
              </fieldset>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="text-[13px] text-muted">{t.rich("win", { xp: stake * 2, b: (c) => <span className="font-semibold tabular-nums text-fg">{c}</span> })}</span>
                <Button onClick={bid} loading={pending} disabled={balance < stake}>{balance < stake ? t("need", { n: stake - balance }) : t("betBtn", { xp: stake })}</Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
