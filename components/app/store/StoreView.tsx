"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SectionTabs } from "@/components/app/SectionTabs";
import { STORE_CATS, FILTERS, type StoreCat, type Filter } from "@/lib/store-sections";
import { catalogText } from "@/lib/i18n/catalog";
import { fmtNum } from "@/lib/i18n/locale";
import { Zap, Check, Lock, ShoppingBag, Crown, Package } from "lucide-react";
import { Button, Card, EmptyState, Modal, PageHeader, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { equipItem, purchaseItem, unequipSlot } from "@/lib/actions/store";
import { ItemPreview } from "./ItemPreview";
import { ScrollRow } from "@/components/app/ScrollRow";
import { fmtDateTime } from "@/lib/format";

export type StoreItem = { id: string; name: string; description: string; category: string; price_xp: number; tier_required: string; preview: Record<string, unknown>; min_level: number; owned: boolean; equipped: boolean; available: boolean };

const SLOT: Record<string, string> = { avatar: "avatar", frame: "frame", title: "title", badge: "badge", accent: "accent", background: "background", layout: "layout", effect: "effect" };

export type PurchaseRow = { id: string; name: string; category: string; price_xp: number; created_at: string };

export function StoreView({ items, balance, level, history, cat, initialFilter = "all" }: { items: StoreItem[]; balance: number; level: number; history: PurchaseRow[]; cat: StoreCat; initialFilter?: Filter }) {
  const [tab, setTab] = useState<Filter>(initialFilter);
  const [confirm, setConfirm] = useState<StoreItem | null>(null);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const t = useTranslations("store");
  const lc = useLocale();
  const num = (n: number) => fmtNum(n, lc);
  const tierName = (x: string) => x[0].toUpperCase() + x.slice(1);
  const router = useRouter();

  const inCat = (i: StoreItem) => (STORE_CATS[cat] as readonly string[]).includes(i.category);
  const shown = useMemo(() => items.filter((i) => {
    if (tab === "history" || !inCat(i)) return false;
    if (tab === "owned") return i.owned || (i.tier_required !== "free" && i.available);
    if (tab === "equipped") return i.equipped;
    if (tab === "plan") return i.tier_required !== "free";
    return i.tier_required === "free";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [items, tab, cat]);

  const buy = (i: StoreItem) => start(async () => {
    const r = await purchaseItem(i.id);
    setConfirm(null);
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", t("unlocked", { name: catalogText(r.data.name, lc) }), r.data.slot ? t("equipHint") : t("widgetHint"));
    router.refresh();
  });
  const equip = (i: StoreItem) => start(async () => {
    const r = i.equipped ? await unequipSlot(SLOT[i.category]) : await equipItem(i.id);
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", i.equipped ? t("unequipped") : t("equippedToast", { name: i.name }));
    router.refresh();
  });

  return (
    <>
      <StoreSections current={cat} />
      <PageHeader title={t("title")} subtitle={t("subtitle")}
        actions={<span className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet/30 bg-violet/10 px-4 text-[14px] font-semibold text-violet-3"><Zap className="size-4" />{num(balance)} XP</span>} />
      <ScrollRow className="mb-5" role="tablist" label={t("filters")}>
        {FILTERS.map((x) => (
          <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
            className={`h-9 shrink-0 rounded-full border px-4 text-[13px] transition ${tab === x ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{t(`filter.${x}`)}</button>
        ))}
      </ScrollRow>
      {tab === "plan" ? <p className="mb-4 text-[13px] text-muted">{t("planNote")}</p> : null}
      {tab === "history" ? (
        history.length === 0 ? <EmptyState icon={<ShoppingBag className="size-5" />} title={t("noPurchases")} body={t("noPurchasesBody")} /> : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span className="min-w-0"><span className="block truncate">{h.name}</span><span className="text-[12px] text-subtle">{t.has(`cat.${h.category}`) ? t(`cat.${h.category}`) : h.category} · {fmtDateTime(h.created_at, undefined, lc)}</span></span>
                <span className="font-medium tabular-nums text-z-orange">−{num(h.price_xp)} XP</span>
              </li>
            ))}
          </ul>
        )
      ) : shown.length === 0 ? (
        <EmptyState icon={tab === "owned" || tab === "equipped" ? <Package className="size-5" /> : <ShoppingBag className="size-5" />} title={tab === "owned" || tab === "equipped" ? t("invEmpty") : t("nothing")} body={tab === "owned" || tab === "equipped" ? t("invEmptyBody") : undefined} action={tab === "owned" ? <Button onClick={() => setTab("all")}>{t("browse")}</Button> : undefined} />
      ) : (
        <><h2 className="sr-only">{t("sections")}</h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((i) => {
            const exclusive = i.tier_required !== "free";
            const short = Math.max(0, i.price_xp - balance);
            const levelLocked = !exclusive && !i.owned && level < i.min_level;
            return (
              <li key={i.id}>
                <Card as="article" className={`flex h-full flex-col p-3 transition sm:p-4 hover:-translate-y-0.5 hover:border-line-strong ${i.equipped ? "border-violet/50" : ""}`}>
                  <ItemPreview category={i.category} preview={i.preview} name={i.name} />
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <h3 className="min-w-0 text-[14.5px] font-semibold">{i.name}</h3>
                    {i.equipped ? <Pill tone="violet"><Check className="size-3" />{t("equipped")}</Pill> : i.owned ? <Pill tone="green">{t("owned")}</Pill> : exclusive ? <Pill tone="gold"><Crown className="size-3" />{tierName(i.tier_required)}</Pill> : null}
                  </div>
                  <p className="mt-1 flex-1 text-[12.5px] text-muted">{i.description}{!exclusive && i.min_level > level && !i.owned ? <span className="mt-1 block text-[11.5px] text-subtle">{t("reqLevel", { n: i.min_level })}</span> : null}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:mt-4">
                    {exclusive ? <span className="text-[12px] text-muted">{i.available ? t("included") : t("planName", { tier: tierName(i.tier_required) })}</span>
                      : <span className="inline-flex items-center gap-1 text-[14px] font-semibold"><Zap className="size-3.5 text-violet-3" aria-hidden="true" />{num(i.price_xp)} XP</span>}
                    {i.owned || (exclusive && i.available) ? (
                      i.category === "widget" ? <span className="text-[12px] text-muted">{t("enableHome")}</span>
                        : <Button size="sm" variant={i.equipped ? "secondary" : "primary"} onClick={() => equip(i)} loading={pending}>{i.equipped ? t("unequip") : t("equip")}</Button>
                    ) : exclusive ? (
                      <a href="/pricing" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong px-3 text-[12.5px] text-fg-2 hover:border-violet/50"><Lock className="size-3" />{t("upgrade")}</a>
                    ) : (
                      levelLocked ? <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-3 text-[12.5px] text-muted" title={t("youAre", { n: level })}><Lock className="size-3" />{t("levelN", { n: i.min_level })}</span>
                        : <Button size="sm" onClick={() => setConfirm(i)} disabled={short > 0} title={short ? t("needTitle", { n: short }) : undefined}>{short ? t("needShort", { n: short }) : t("unlock")}</Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul></>
      )}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={t("confirm")}>
        {confirm ? (
          <>
            <ItemPreview category={confirm.category} preview={confirm.preview} name={confirm.name} />
            <p className="mt-4 text-[14px]">{t.rich("confirmQ", { name: confirm.name, xp: num(confirm.price_xp), b: (c) => <strong>{c}</strong> })}</p>
            <p className="mt-1 text-[13px] text-muted">{t("after", { xp: num(balance - confirm.price_xp) })}</p>
            <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(null)}>{t("cancel")}</Button><Button onClick={() => buy(confirm)} loading={pending}>{t("unlockFor", { xp: num(confirm.price_xp) })}</Button></div>
          </>
        ) : null}
      </Modal>
    </>
  );
}

/** Store · Themes / Planets / Rewards / Other. Real links, so each section has its own address. */
export function StoreSections({ current }: { current: StoreCat | "planets" }) {
  const t = useTranslations("store");
  const items = (["themes", "planets", "rewards", "other"] as const).map((k) => ({ href: k === "planets" ? "/app/planets" : `/app/store?cat=${k}`, label: t(`sec.${k}`), k }));
  return <SectionTabs label={t("sections")} current={items.find((x) => x.k === current)!.href} items={items} />;
}
