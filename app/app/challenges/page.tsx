import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { catalogText } from "@/lib/i18n/catalog";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getTier } from "@/lib/server/entitlements";
import { tierRank, type Tier } from "@/lib/server/config";
import { updateChallenges } from "@/lib/server/engine";
import { diffDays, localDay } from "@/lib/server/time";
import { ChallengesView, type ChallengeRow, type ParticipationRow } from "@/components/app/challenges/ChallengesView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ch"))("title") };
}

export default async function ChallengesPage() {
  const user = await requireUser();
  const today = localDay(user.timezone);
  await updateChallenges(sql, user.id, today);
  const tier = await getTier(user.id);
  const [challenges, parts] = await Promise.all([
    sql<(Omit<ChallengeRow, "locked" | "joined"> & { tier_required: Tier })[]>`
      select c.id, c.name, c.description, c.metric, c.target, c.duration_days, c.difficulty, c.xp_reward, c.tier_required, c.scope,
        (select count(*)::int from challenge_participants p where p.challenge_id = c.id and p.status in ('active','completed','claimed') and p.window_end >= ${today}) as participants,
        (select coalesce(sum(least(p.progress, c.target)), 0)::int from challenge_participants p where p.challenge_id = c.id and p.status in ('active','completed','claimed') and p.window_end >= ${today}) as combined
      from challenges c
      where c.active and (c.ends_at is null or c.ends_at >= ${today}) order by case c.tier_required when 'free' then 0 when 'silver' then 1 when 'gold' then 2 else 3 end, c.xp_reward`,
    sql<Omit<ParticipationRow, "days_left">[]>`
      select cp.id::text as id, cp.challenge_id, c.name, c.target, cp.progress, cp.status, cp.window_start::text as window_start, cp.window_end::text as window_end, c.xp_reward
      from challenge_participants cp join challenges c on c.id = cp.challenge_id
      where cp.user_id = ${user.id} order by cp.joined_at desc limit 50`,
  ]);
  const lc = await getLocale();
  const activeIds = new Set(parts.filter((p) => p.status === "active" || p.status === "completed").map((p) => p.challenge_id));
  const withDays = parts.map((p) => ({ ...p, name: catalogText(p.name, lc), days_left: Math.max(0, diffDays(p.window_end, today) + 1) }));
  return (
    <ChallengesView
      challenges={challenges.map((c) => ({ ...c, name: catalogText(c.name, lc), description: catalogText(c.description, lc), locked: tierRank(tier) < tierRank(c.tier_required), joined: activeIds.has(c.id) }))}
      mine={withDays.filter((p) => p.status === "active" || p.status === "completed")}
      history={withDays.filter((p) => ["claimed", "expired", "left"].includes(p.status))}
    />
  );
}
