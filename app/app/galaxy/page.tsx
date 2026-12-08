import type { Metadata } from "next";
import { requireUser } from "@/lib/server/auth";
import { itemPrices, loadGalaxy, loadInventory, loadLadder, loadLayouts } from "@/lib/server/galaxy";
import { sql } from "@/lib/server/db";
import { dailyCounts } from "@/lib/server/engine";
import { localDay } from "@/lib/server/time";
import { dailyPicks, dailyProgress } from "@/lib/game/daily";
import { getTier } from "@/lib/server/entitlements";
import type { PlanTier } from "@/lib/game/rewards";
import { asLocale, galaxyMessages } from "@/lib/i18n/messages";
import { GalaxyView } from "@/components/app/galaxy/GalaxyView";

export const metadata: Metadata = { title: "Galaxy" };

export default async function GalaxyPage() {
  const user = await requireUser();
  const [g, ladder, tier, inventory, layouts, prices, [vis]] = await Promise.all([
    loadGalaxy(user), loadLadder(user.id), getTier(user.id), loadInventory(sql, user.id), loadLayouts(sql, user.id), itemPrices(),
    sql<{ show_galaxy: boolean; is_public: boolean; username: string }[]>`select show_galaxy, is_public, username::text as username from users where id = ${user.id}`,
  ]);
  const today = localDay(user.timezone);
  const [counts, doneRows] = await Promise.all([
    dailyCounts(sql, user.id, today, user.timezone),
    sql<{ challenge_id: string }[]>`select challenge_id from daily_challenges_done where user_id = ${user.id} and day = ${today}`,
  ]);
  const daily = dailyPicks(today).map((c) => {
    const p = dailyProgress(c, counts);
    return { id: c.id, value: p.value, target: c.target, base: c.base, done: doneRows.some((r) => r.challenge_id === c.id) };
  });
  const locale = asLocale(user.locale);
  return (
    <GalaxyView
      locale={locale}
      messages={galaxyMessages(locale)}
      rewards={{
        ladder: { owned: ladder.owned, stats: ladder.stats, prices: ladder.prices, tier: tier as PlanTier },
        inventory, layouts, itemPrices: prices, showGalaxy: vis?.show_galaxy ?? false, isPublic: vis?.is_public ?? false, username: vis?.username ?? "", daily,
      }}
      initial={{ levels: g.levels, balance: g.balance, streak: g.streak, daysSinceActive: g.daysSinceActive, tuning: g.tuning }}
    />
  );
}
