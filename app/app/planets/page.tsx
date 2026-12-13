import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { itemPrices } from "@/lib/server/galaxy";
import { PLANETS, PLANET_IDS } from "@/lib/game/planets";
import { findItem, itemPrice } from "@/lib/game/galaxy-items";
import { PlanetStore } from "@/components/app/planets/PlanetStore";
import { StoreSections } from "@/components/app/store/StoreView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("planets"))("title") };
}

export default async function PlanetsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const user = await requireUser();
  const [rows, overrides] = await Promise.all([
    sql<{ item_id: string }[]>`select distinct item_id from galaxy_inventory where user_id = ${user.id} and item_id = any(${PLANET_IDS as string[]})`,
    itemPrices(),
  ]);
  // Same price function the purchase action charges with.
  const prices = Object.fromEntries(PLANETS.map((p) => [p.id, itemPrice(findItem(p.id)!, overrides)]));
  return <><StoreSections current="planets" /><PlanetStore balance={user.xp_balance} owned={rows.map((r) => r.item_id)} prices={prices} initialTab={tab} /></>;
}
