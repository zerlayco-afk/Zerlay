import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { itemPrices } from "@/lib/server/galaxy";
import { findPlanet } from "@/lib/game/planets";
import { findItem, itemPrice } from "@/lib/game/galaxy-items";
import { PlanetDetail } from "@/components/app/planets/PlanetDetail";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!findPlanet(id)) return {};
  const t = await getTranslations("planets");
  return { title: `${t(`bodies.${id}.name`)} · ${t("title")}` };
}

export default async function PlanetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = findPlanet(id);
  if (!body) notFound();
  const user = await requireUser();
  const [[row], overrides] = await Promise.all([
    sql<{ n: number }[]>`select count(*)::int as n from galaxy_inventory where user_id = ${user.id} and item_id = ${id}`,
    itemPrices(),
  ]);
  const price = itemPrice(findItem(id)!, overrides);
  return <PlanetDetail id={id} balance={user.xp_balance} owned={(row?.n ?? 0) > 0} price={price} />;
}
