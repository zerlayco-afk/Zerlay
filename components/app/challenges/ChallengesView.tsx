"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fmtDay, fmtNum } from "@/lib/i18n/locale";
import { Trophy, Zap, CalendarRange, Lock, Gift, LogOut, CheckCircle2, Users } from "lucide-react";
import { Button, Card, EmptyState, PageHeader, Pill, ProgressBar, type PillTone } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { claimChallenge, joinChallenge, leaveChallenge } from "@/lib/actions/challenges";

export type ChallengeRow = { id: string; name: string; description: string; metric: string; target: number; duration_days: number; difficulty: string; xp_reward: number; tier_required: string; scope: string; participants: number; combined: number; locked: boolean; joined: boolean };
export type ParticipationRow = { id: string; challenge_id: string; name: string; target: number; progress: number; status: string; window_start: string; window_end: string; xp_reward: number; days_left: number };

const diffTone: Record<string, PillTone> = { easy: "green", medium: "orange", hard: "pink" };

export function ChallengesView({ challenges, mine, history }: { challenges: ChallengeRow[]; mine: ParticipationRow[]; history: ParticipationRow[] }) {
  const [pending, start] = useTransition();
  const { toast, reward } = useFeedback();
  const t = useTranslations("ch");
  const lc = useLocale();
  const unit = (metric: string, n: number) => (t.has(`u.${metric}`) ? t(`u.${metric}`, { n, count: fmtNum(n, lc) }) : fmtNum(n, lc));
  const day = (d: string) => fmtDay(d, lc);
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, msg?: string) => start(async () => {
    const r = await fn();
    if (!r.ok) { toast("error", (r as { error: string }).error); return; }
    if (msg) toast("success", msg);
    router.refresh();
  });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <section aria-labelledby="mine" className="mb-10">
        <h2 id="mine" className="mb-3 text-[15px] font-semibold">{t("mine")}</h2>
        {mine.length === 0 ? (
          <EmptyState icon={<Trophy className="size-5" />} title={t("noActive")} body={t("noActiveBody")} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {mine.map((p) => {
              const pct = (Math.min(p.progress, p.target) / p.target) * 100;
              return (
                <li key={p.id}>
                  <Card className={`p-5 ${p.status === "completed" ? "border-z-green/40" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold">{p.name}</h3>
                      {p.status === "completed" ? <Pill tone="green"><CheckCircle2 className="size-3" />{t("complete")}</Pill> : <Pill tone="neutral">{t("daysLeft", { n: p.days_left })}</Pill>}
                    </div>
                    <p className="mt-1 text-[12.5px] text-muted">{day(p.window_start)} – {day(p.window_end)}</p>
                    <div className="mt-4 flex justify-between text-[13px]"><span className="tabular-nums">{Math.min(p.progress, p.target)} / {p.target}</span><span className="text-muted">{Math.round(pct)}%</span></div>
                    <ProgressBar value={pct} className="mt-1.5" tone={p.status === "completed" ? "green" : "violet"} label={t("progressOf", { name: p.name })} />
                    <div className="mt-4 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[13px] font-medium"><Zap className="size-3.5 text-violet-3" />{p.xp_reward} XP</span>
                      {p.status === "completed" ? (
                        <Button size="sm" loading={pending} onClick={() => start(async () => { const r = await claimChallenge(p.id); if (!r.ok) { toast("error", r.error); return; } reward(r.data); router.refresh(); })}><Gift className="size-3.5" />{t("claim")}</Button>
                      ) : (
                        <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => leaveChallenge(p.id), t("left"))}><LogOut className="size-3.5" />{t("leave")}</Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="browse">
        <h2 id="browse" className="mb-3 text-[15px] font-semibold">{t("browse")}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {challenges.map((c) => (
            <li key={c.id}>
              <Card as="article" className="flex h-full flex-col p-5 transition hover:border-line-strong">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Pill tone={diffTone[c.difficulty]}>{t.has(`diff.${c.difficulty}`) ? t(`diff.${c.difficulty}`) : c.difficulty}</Pill>
                  <Pill tone="neutral"><CalendarRange className="size-3" />{t("days", { n: c.duration_days })}</Pill>
                  {c.tier_required !== "free" ? <Pill tone="gold">{t.has(`tier.${c.tier_required}`) ? t(`tier.${c.tier_required}`) : c.tier_required}</Pill> : null}
                  {c.scope === "community" ? <Pill tone="violet"><Users className="size-3" />{t("community")}</Pill> : null}
                </div>
                <h3 className="mt-3 font-semibold">{c.name}</h3>
                <p className="mt-1 text-[13px] text-muted">{c.description}</p>
                <p className="mt-3 text-[12px] text-subtle">{t(c.duration_days === 1 ? "goalToday" : "goal", { what: c.metric === "focus_minutes" && c.target >= 60 && c.target % 60 === 0 ? t("hoursFocus", { n: c.target / 60 }) : unit(c.metric, c.target) })}</p>
                {c.scope === "community" ? (
                  <p className="mt-1 text-[12px] text-muted">{c.participants === 0 ? t("noOne") : t("people", { n: c.participants, total: unit(c.metric, c.combined) })}</p>
                ) : null}
                <div className="mt-auto flex h-12 items-end justify-between pt-4">
                  <span className="inline-flex h-8 items-center gap-1 text-[14px] font-semibold"><Zap className="size-3.5 text-violet-3" />{c.xp_reward} XP</span>
                  {c.joined ? <span className="inline-flex h-8 items-center gap-1 rounded-lg bg-violet/12 px-3 text-[12.5px] font-medium text-violet-3"><CheckCircle2 className="size-3.5" />{t("joined")}</span> : c.locked ? (
                    <a href="/pricing" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong px-3 text-[12.5px] text-fg-2 hover:border-violet/50"><Lock className="size-3" />{t("upgrade")}</a>
                  ) : <Button size="sm" loading={pending} onClick={() => run(() => joinChallenge(c.id), t("joinedToast", { name: c.name }))}>{t("join")}</Button>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {history.length ? (
        <section aria-labelledby="hist" className="mt-10">
          <h2 id="hist" className="mb-3 text-[15px] font-semibold">{t("history")}</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13.5px]">
                <span>{h.name}</span>
                <span className="flex items-center gap-2 text-muted">{h.progress}/{h.target}
                  <Pill tone={h.status === "claimed" ? "green" : h.status === "expired" ? "pink" : "neutral"}>{h.status === "claimed" ? `+${h.xp_reward} XP` : t.has(`st.${h.status}`) ? t(`st.${h.status}`) : h.status}</Pill>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
