import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { catalogText } from "@/lib/i18n/catalog";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getShell } from "@/lib/server/queries";
import { tierRank, type Tier } from "@/lib/server/config";
import { StoreView, type StoreItem } from "@/components/app/store/StoreView";
import { storeRoute } from "@/lib/store-sections";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("store"))("title") };
}

export default async function StorePage({ searchParams }: { searchParams: Promise<{ tab?: string; cat?: string }> }) {
  const { tab, cat } = await searchParams;
  const route = storeRoute(tab, cat);
  if (!route) redirect("/app/planets");
  const user = await requireUser();
  const shell = await getShell(user);
  const rows = await sql<{ id: string; name: string; description: string; category: string; price_xp: number; tier_required: Tier; preview: Record<string, unknown>; min_level: number }[]>`
    select id, name, description, category, price_xp, tier_required, preview, min_level from store_items where active order by sort, price_xp`;
  const history = await sql<{ id: string; name: string; category: string; price_xp: number; created_at: string }[]>`
    select p.id::text as id, s.name, s.category, p.price_xp, p.created_at::text as created_at
    from purchases p join store_items s on s.id = p.item_id where p.user_id = ${user.id} order by p.created_at desc limit 100`;
  const lc = await getLocale();
  const equippedIds = new Set(Object.values(shell.equipped).map((e) => e.item_id));
  const items: StoreItem[] = rows.map((r) => ({
    ...r, name: catalogText(r.name, lc), description: catalogText(r.description, lc), owned: shell.owned.has(r.id), equipped: equippedIds.has(r.id), available: tierRank(shell.tier) >= tierRank(r.tier_required),
  }));
  return <StoreView items={items} balance={user.xp_balance} level={shell.level.level} history={history.map((h) => ({ ...h, name: catalogText(h.name, lc) }))} cat={route.cat} initialFilter={route.filter} key={`${route.cat}-${route.filter}`} />;
}
