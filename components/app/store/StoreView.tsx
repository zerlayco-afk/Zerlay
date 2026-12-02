"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Zap, Check, Lock, ShoppingBag, Crown, Package } from "lucide-react";
import { Button, Card, EmptyState, Modal, PageHeader, Pill } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { equipItem, purchaseItem, unequipSlot } from "@/lib/actions/store";
import { ItemPreview } from "./ItemPreview";
import { ScrollRow } from "@/components/app/ScrollRow";
import { fmtDateTime } from "@/lib/format";

export type StoreItem = { id: string; name: string; description: string; category: string; price_xp: number; tier_required: string; preview: Record<string, unknown>; min_level: number; owned: boolean; equipped: boolean; available: boolean };

const TABS = [
  { id: "all", label: "All" },
  { id: "profile", label: "Profile", cats: ["avatar", "frame", "title", "badge"] },
  { id: "themes", label: "Themes", cats: ["accent", "background"] },
  { id: "productivity", label: "Productivity", cats: ["widget", "layout", "effect"] },
  { id: "plan", label: "Plan exclusives" },
  { id: "inventory", label: "Inventory" },
  { id: "history", label: "Purchase history" },
] as const;
const SLOT: Record<string, string> = { avatar: "avatar", frame: "frame", title: "title", badge: "badge", accent: "accent", background: "background", layout: "layout", effect: "effect" };

export type PurchaseRow = { id: string; name: string; category: string; price_xp: number; created_at: string };

export function StoreView({ items, balance, level, history, initialTab }: { items: StoreItem[]; balance: number; level: number; history: PurchaseRow[]; initialTab?: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>(TABS.some((t) => t.id === initialTab) ? (initialTab as (typeof TABS)[number]["id"]) : "all");
  const [confirm, setConfirm] = useState<StoreItem | null>(null);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();

  const shown = useMemo(() => items.filter((i) => {
    const t = TABS.find((x) => x.id === tab)!;
    if (tab === "history") return false;
    if (tab === "inventory") return i.owned || (i.tier_required !== "free" && i.available);
    if (tab === "plan") return i.tier_required !== "free";
    if (tab === "all") return i.tier_required === "free";
    return "cats" in t && (t.cats as readonly string[]).includes(i.category) && i.tier_required === "free";
  }), [items, tab]);

  const buy = (i: StoreItem) => start(async () => {
    const r = await purchaseItem(i.id);
    setConfirm(null);
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", `${r.data.name} unlocked`, r.data.slot ? "Equip it from here or your Inventory." : "Turn it on from the dashboard’s Customize menu.");
    router.refresh();
  });
  const equip = (i: StoreItem) => start(async () => {
    const r = i.equipped ? await unequipSlot(SLOT[i.category]) : await equipItem(i.id);
    if (!r.ok) { toast("error", r.error); return; }
    toast("success", i.equipped ? "Unequipped" : `${i.name} equipped`);
    router.refresh();
  });

  return (
    <>
      <PageHeader title="Rewards Store" subtitle="Spend XP you’ve earned on profile and workspace upgrades. XP has no cash value."
        actions={<span className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet/30 bg-violet/10 px-4 text-[14px] font-semibold text-violet-3"><Zap className="size-4" />{balance.toLocaleString()} XP</span>} />
      <ScrollRow className="mb-5" role="tablist" label="Store sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`h-9 shrink-0 rounded-full border px-4 text-[13px] transition ${tab === t.id ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>{t.label}</button>
        ))}
      </ScrollRow>
      {tab === "plan" ? <p className="mb-4 text-[13px] text-muted">These come with Silver, Gold or Diamond and can’t be bought with XP. You keep everything you bought with XP if your plan changes.</p> : null}
      {tab === "history" ? (
        history.length === 0 ? <EmptyState icon={<ShoppingBag className="size-5" />} title="No purchases yet" body="Items you unlock with XP appear here." /> : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
            {history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span className="min-w-0"><span className="block truncate">{h.name}</span><span className="text-[12px] capitalize text-subtle">{h.category} · {fmtDateTime(h.created_at)}</span></span>
                <span className="font-medium tabular-nums text-z-orange">−{h.price_xp.toLocaleString()} XP</span>
              </li>
            ))}
          </ul>
        )
      ) : shown.length === 0 ? (
        <EmptyState icon={tab === "inventory" ? <Package className="size-5" /> : <ShoppingBag className="size-5" />} title={tab === "inventory" ? "Your inventory is empty" : "Nothing here yet"} body={tab === "inventory" ? "Complete tasks to earn XP, then unlock your first reward." : undefined} action={tab === "inventory" ? <Button onClick={() => setTab("all")}>Browse the store</Button> : undefined} />
      ) : (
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
                    {i.equipped ? <Pill tone="violet"><Check className="size-3" />Equipped</Pill> : i.owned ? <Pill tone="green">Owned</Pill> : exclusive ? <Pill tone="gold"><Crown className="size-3" />{i.tier_required[0].toUpperCase() + i.tier_required.slice(1)}</Pill> : null}
                  </div>
                  <p className="mt-1 flex-1 text-[12.5px] text-muted">{i.description}{!exclusive && i.min_level > level && !i.owned ? <span className="mt-1 block text-[11.5px] text-subtle">Requires level {i.min_level}</span> : null}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:mt-4">
                    {exclusive ? <span className="text-[12px] text-muted">{i.available ? "Included in your plan" : `${i.tier_required[0].toUpperCase() + i.tier_required.slice(1)} plan`}</span>
                      : <span className="inline-flex items-center gap-1 text-[14px] font-semibold"><Zap className="size-3.5 text-violet-3" />{i.price_xp.toLocaleString()}</span>}
                    {i.owned || (exclusive && i.available) ? (
                      i.category === "widget" ? <span className="text-[12px] text-muted">Enable on Home</span>
                        : <Button size="sm" variant={i.equipped ? "secondary" : "primary"} onClick={() => equip(i)} loading={pending}>{i.equipped ? "Unequip" : "Equip"}</Button>
                    ) : exclusive ? (
                      <a href="/pricing" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong px-3 text-[12.5px] text-fg-2 hover:border-violet/50"><Lock className="size-3" />Upgrade</a>
                    ) : (
                      levelLocked ? <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-3 text-[12.5px] text-muted" title={`You’re level ${level}`}><Lock className="size-3" />Level {i.min_level}</span>
                        : <Button size="sm" onClick={() => setConfirm(i)} disabled={short > 0} title={short ? `You need ${short} more XP` : undefined}>{short ? `Need ${short}` : "Unlock"}</Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Confirm purchase">
        {confirm ? (
          <>
            <ItemPreview category={confirm.category} preview={confirm.preview} name={confirm.name} />
            <p className="mt-4 text-[14px]">Unlock <strong>{confirm.name}</strong> for <strong>{confirm.price_xp.toLocaleString()} XP</strong>?</p>
            <p className="mt-1 text-[13px] text-muted">Balance after purchase: {(balance - confirm.price_xp).toLocaleString()} XP. Your level and leaderboard XP don’t change.</p>
            <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(null)}>Cancel</Button><Button onClick={() => buy(confirm)} loading={pending}>Unlock for {confirm.price_xp} XP</Button></div>
          </>
        ) : null}
      </Modal>
    </>
  );
}
