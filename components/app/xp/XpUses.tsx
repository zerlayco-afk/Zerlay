"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
  const [pending, start] = useTransition();
  const stakes = STAKES.filter((s) => s >= rules.betMinStake && s <= rules.betMaxStake);
  const targets = TARGETS.filter((t) => t >= rules.betMinTarget && t <= rules.betMaxTarget);
  const [stake, setStake] = useState(stakes[1] ?? stakes[0] ?? rules.betMinStake);
  const [target, setTarget] = useState(targets[1] ?? targets[0] ?? rules.betMinTarget);

  const buy = () => start(async () => {
    const r = await buyStreakFreeze();
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", `Streak Freeze ready. You hold ${r.data.freezes}.`);
    router.refresh();
  });
  const bid = () => start(async () => {
    const r = await placeFocusBet({ stake, target });
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", `Bet placed: ${target} focus sessions this week for ${stake * 2} XP back.`);
    router.refresh();
  });

  return (
    <section className="mt-8" aria-labelledby="spend">
      <h2 id="spend" className="mb-3 text-[15px] font-semibold">Use your XP</h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="flex flex-col p-5" aria-labelledby="freeze-t">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-z-blue/12 text-z-blue"><Snowflake className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h3 id="freeze-t" className="text-[14.5px] font-semibold">Streak Freeze</h3>
              <p className="mt-0.5 text-[13px] text-muted">Covers one missed day so your {streak > 0 ? `${streak}-day ` : ""}streak survives. It’s used automatically.</p>
            </div>
          </div>
          <div className="mb-4 mt-4 flex items-center gap-1.5" aria-label={`You hold ${freezes} of ${rules.freezeMax} freezes`}>
            {Array.from({ length: rules.freezeMax }, (_, i) => (
              <span key={i} className={`grid size-8 place-items-center rounded-lg border ${i < freezes ? "border-z-blue/40 bg-z-blue/12 text-z-blue" : "border-dashed border-line-strong text-subtle"}`}><Snowflake className="size-4" aria-hidden="true" /></span>
            ))}
            <span className="ml-1.5 text-[12.5px] tabular-nums text-muted">{freezes} of {rules.freezeMax} held</span>
          </div>
          <p className={`mb-4 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px] ${freezes ? "bg-z-blue/[0.07] text-fg-2" : "bg-fg/[0.03] text-muted"}`}>
            {freezes ? <ShieldCheck className="mt-px size-4 shrink-0 text-z-blue" aria-hidden="true" /> : <ShieldAlert className="mt-px size-4 shrink-0 text-subtle" aria-hidden="true" />}
            {freezes ? `Your streak is protected for ${freezes === 1 ? "one missed day" : `${freezes} missed days`}. A freeze is used only when you would otherwise lose the streak.` : "Your streak isn’t protected right now. Missing a day resets it to zero."}
          </p>
          <p className="mb-4 text-[12.5px] text-muted">Hold up to {rules.freezeMax} at a time. Spending XP never lowers your leaderboard place.</p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-[13px] text-muted"><span className="font-semibold tabular-nums text-fg">{rules.freezePrice} XP</span> each</span>
            <Button onClick={buy} loading={pending} disabled={freezes >= rules.freezeMax || balance < rules.freezePrice}>
              {freezes >= rules.freezeMax ? "Fully stocked" : balance < rules.freezePrice ? `Need ${rules.freezePrice - balance} more XP` : "Buy a freeze"}
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col p-5" aria-labelledby="bet-t">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet/12 text-violet-3"><Target className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h3 id="bet-t" className="text-[14.5px] font-semibold">Focus Bet</h3>
              <p className="mt-0.5 text-[13px] text-muted">Stake XP on finishing a number of 10+ minute focus sessions by Sunday. Hit it and you get double back. Miss it and the stake is gone.</p>
            </div>
          </div>
          {bet ? (
            <div className="mt-auto pt-4">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-fg-2">{bet.status === "won" ? <span className="inline-flex items-center gap-1 text-z-green"><Check className="size-4" />Won this week</span> : bet.status === "lost" ? "Lost this week" : `${bet.done} of ${bet.target} sessions`}</span>
                <span className="tabular-nums text-muted">{bet.stake} XP staked · {bet.stake * 2} XP if won</span>
              </div>
              <ProgressBar value={Math.min(100, (bet.done / bet.target) * 100)} className="mt-2" tone={bet.status === "won" ? "green" : "violet"} label="Focus Bet progress" />
              <p className="mt-2 text-[12.5px] text-muted">{bet.status === "active" ? "Only sessions finished after you placed the bet count. A new bet opens on Monday." : "A new bet opens on Monday."}</p>
            </div>
          ) : (
            <div className="mt-auto space-y-3 pt-5">
              <fieldset>
                <legend className="mb-1.5 text-[12px] text-muted">Sessions this week</legend>
                <div className="grid grid-cols-4 gap-1.5">{targets.map((t) => <button key={t} type="button" aria-pressed={target === t} onClick={() => setTarget(t)} className={`h-9 rounded-lg border text-[13px] tabular-nums ${target === t ? "border-violet/50 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{t}</button>)}</div>
              </fieldset>
              <fieldset>
                <legend className="mb-1.5 text-[12px] text-muted">Stake</legend>
                <div className="grid grid-cols-4 gap-1.5">{stakes.map((s) => <button key={s} type="button" aria-pressed={stake === s} onClick={() => setStake(s)} disabled={balance < s} title={balance < s ? `You need ${s - balance} more XP` : undefined} className={`h-9 rounded-lg border text-[13px] tabular-nums disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-50 ${stake === s ? "border-violet/50 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{s} XP</button>)}</div>
              </fieldset>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <span className="text-[13px] text-muted">Win <span className="font-semibold tabular-nums text-fg">{stake * 2} XP</span></span>
                <Button onClick={bid} loading={pending} disabled={balance < stake}>{balance < stake ? `Need ${stake - balance} more XP` : `Bet ${stake} XP`}</Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
