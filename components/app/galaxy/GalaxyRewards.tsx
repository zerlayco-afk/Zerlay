"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, RotateCw, Trash2 } from "lucide-react";
import {
  GALAXY_ITEMS, RARITY_COLOR, RARITY_ORDER, checkBuy, findItem, itemPrice,
  type GalaxyItem, type ItemPrices, type Placement, type Rarity,
} from "@/lib/game/galaxy-items";
import { GALAXY_LADDER, findStep, highestStep, type GalaxyStepId, type PlanTier } from "@/lib/game/rewards";
import { buyGalaxyItem, saveGalaxyLayout, setShowGalaxy } from "@/lib/actions/galaxy";
import type { T } from "@/lib/i18n/t";
import { Alert, Card } from "@/components/app/ui";
import { GalaxyLadder, type LadderInitial } from "./GalaxyLadder";
import { ItemArt } from "./ItemArt";
import { FlatOr3D, GalaxyTilt } from "./GalaxyTilt";
import { SolarSystem } from "@/components/app/planets/SolarSystem";
import { useFeedback } from "@/components/app/RewardProvider";

export type Instance = { id: string; item_id: string; source: "purchase" | "collectible" };
export type RewardsInitial = {
  ladder: LadderInitial;
  inventory: Instance[];
  layouts: { galaxy_id: GalaxyStepId; placements: Placement[]; version: number }[];
  itemPrices: ItemPrices;
  showGalaxy: boolean;
  isPublic: boolean;
  username: string;
  daily: { id: string; value: number; target: number; base: number; done: boolean }[];
};

type Tab = "ladder" | "shop" | "collection" | "arrange";
const TABS: Tab[] = ["ladder", "shop", "collection", "arrange"];

export function GalaxyRewards({ t, initial, balance, setBalance, fmt }: {
  t: T; initial: RewardsInitial; balance: number; setBalance: (n: number) => void; fmt: (n: number) => string;
}) {
  const [tab, setTab] = useState<Tab>("ladder");
  const [owned, setOwned] = useState<GalaxyStepId[]>(initial.ladder.owned);
  const [inventory, setInventory] = useState<Instance[]>(initial.inventory);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Open the tab named in the URL hash (e.g. a notification link to /app/galaxy#collection), also when
  // only the hash changes on this page.
  useEffect(() => {
    const read = () => { const h = window.location.hash.slice(1) as Tab; if (TABS.includes(h)) setTab(h); };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const choose = (k: Tab) => { setTab(k); try { history.replaceState(null, "", `#${k}`); } catch { /* ignore */ } };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + TABS.length) % TABS.length;
    choose(TABS[n]); tabRefs.current[n]?.focus();
  };

  return (
    <section aria-label={t("shop.tabsLabel")} className="space-y-3">
      <SolarSystem t={t} ownedIds={inventory.map((i) => i.item_id)} prices={initial.itemPrices} fmt={fmt} />
      <div role="tablist" aria-label={t("shop.tabsLabel")} className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line-strong p-1 [scrollbar-width:none]">
        {TABS.map((k, i) => (
          <button key={k} ref={(el) => { tabRefs.current[i] = el; }} role="tab" type="button" id={`gtab-${k}`} aria-controls={`gpanel-${k}`} aria-selected={tab === k} tabIndex={tab === k ? 0 : -1}
            onClick={() => choose(k)} onKeyDown={(e) => onKey(e, i)}
            className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-[13.5px] font-medium ${tab === k ? "bg-fg/[0.08] text-fg" : "text-muted hover:text-fg"}`}>
            {t(`shop.tabs.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`gpanel-${tab}`} aria-labelledby={`gtab-${tab}`}>
        {tab === "ladder" ? (<div className="space-y-3">
          <Daily t={t} items={initial.daily} />
          <GalaxyLadder t={t} initial={{ ...initial.ladder, owned }} balance={balance} fmt={fmt}
            onUnlocked={(b) => setBalance(b)} onOwned={setOwned} />
        </div>) : tab === "shop" ? (
          <Shop t={t} owned={owned} tier={initial.ladder.tier} inventory={inventory} balance={balance} prices={initial.itemPrices} fmt={fmt}
            onBought={(inst, b) => { setInventory((v) => [...v, inst]); setBalance(b); }} />
        ) : tab === "collection" ? (
          <Collection t={t} inventory={inventory} />
        ) : (
          <Arrange t={t} owned={owned} inventory={inventory} layouts={initial.layouts} showGalaxy={initial.showGalaxy} isPublic={initial.isPublic} username={initial.username} />
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- daily challenges

function Daily({ t, items }: { t: T; items: RewardsInitial["daily"] }) {
  return (
    <Card className="p-4 sm:p-5" aria-labelledby="daily-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="daily-title" className="font-display text-[17px] font-semibold tracking-tight">{t("daily.title")}</h2>
        <p className="text-[12px] text-muted">{t("daily.subtitle")}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-3">
        {items.map((d) => (
          <li key={d.id} data-daily={d.id} data-done={d.done} className={`rounded-xl border p-3 ${d.done ? "border-z-green/40 bg-z-green/[0.06]" : "border-line"}`}>
            <p className="text-[13.5px] font-medium">{t(`daily.items.${d.id}`)}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/[0.08]" role="progressbar" aria-valuenow={d.value} aria-valuemin={0} aria-valuemax={d.target} aria-label={t(`daily.items.${d.id}`)}>
              <div className={`h-full rounded-full ${d.done ? "bg-z-green" : "bg-[#ee8f4a]"}`} style={{ width: `${(d.value / d.target) * 100}%` }} />
            </div>
            <p className="mt-1.5 flex justify-between text-[12px] text-muted">
              <span className="tabular-nums">{d.value}/{d.target}</span>
              <span>{d.done ? t("daily.done") : t("daily.reward", { n: d.base })}</span>
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- shop

function Shop({ t, owned, tier, inventory, balance, prices, fmt, onBought }: {
  t: T; owned: GalaxyStepId[]; tier: PlanTier; inventory: Instance[]; balance: number; prices: ItemPrices; fmt: (n: number) => string;
  onBought: (inst: Instance, balance: number) => void;
}) {
  const [filter, setFilter] = useState<Rarity | "all">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { reward: feedback } = useFeedback();
  const top = highestStep(owned).id;
  const items = GALAXY_ITEMS.filter((i) => !i.collectible && !i.solar && (filter === "all" || i.rarity === filter));
  const count = (id: string) => inventory.filter((x) => x.item_id === id).length;

  async function buy(item: GalaxyItem) {
    setBusy(item.id); setError(null); setDone(null);
    const res = await buyGalaxyItem(item.id, crypto.randomUUID());
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    onBought({ id: res.data.instanceId, item_id: item.id, source: "purchase" }, res.data.balance);
    setDone(t("shop.bought", { name: t(`items.${item.id}.name`) }));
    if (res.data.reward) feedback(res.data.reward);
  }

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="sr-only">{t("shop.tabs.shop")}</h2>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-xl text-[12.5px] text-muted">{t("shop.shopNote")}</p>
        <div role="group" aria-label={t("shop.filterRarity")} className="flex flex-wrap gap-1">
          {(["all", "common", "rare", "epic", "legendary"] as const).map((r) => (
            <button key={r} type="button" aria-pressed={filter === r} onClick={() => setFilter(r)}
              className={`h-8 rounded-full border px-3 text-[12.5px] ${filter === r ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>
              {r === "all" ? t("shop.all") : t(`shop.rarity.${r}`)}
            </button>
          ))}
        </div>
      </div>
      <Link href="/app/planets" data-testid="planet-store-link" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-fg/[0.03] px-3.5 py-2.5 text-[13px] hover:bg-fg/[0.06]">
        <span className="text-fg-2">{t("shop.planetStore")}</span>
        <span className="font-medium text-fg">{t("shop.planetStoreCta")} →</span>
      </Link>
      {error ? <div className="mb-3"><Alert tone="error">{error}</Alert></div> : null}
      {done ? <div className="mb-3"><Alert tone="success">{done}</Alert></div> : null}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const n = count(item.id);
          const c = checkBuy(item.id, { topGalaxy: top, tier, ownedCount: n, balance, prices });
          const cost = itemPrice(item, prices);
          const why = c.ok ? null
            : c.reason === "galaxy" ? t("shop.why.galaxy", { galaxy: t(`ladder.steps.${item.minGalaxy}`) })
            : c.reason === "plan" ? t("shop.why.plan", { plan: t(`ladder.plans.${item.tier}`) })
            : c.reason === "limit" ? t("shop.why.limit")
            : c.reason === "not-enough-xp" ? t("shop.why.xp", { xp: fmt(c.short ?? cost) }) : null;
          return (
            <li key={item.id} data-item={item.id} className="flex min-w-0 gap-3 rounded-2xl border border-line bg-[#0b0a10] p-3 text-[#f3e9dc]">
              <span className="grid size-[72px] shrink-0 place-items-center rounded-xl bg-[radial-gradient(circle,#1d1830,#07060a)]"><ItemArt id={`s-${item.id}`} kind={item.kind} visual={item.visual} px={64} /></span>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium leading-tight">{t(`items.${item.id}.name`)}</h3>
                  <span className="shrink-0 text-[11px] font-medium" style={{ color: RARITY_COLOR[item.rarity] }}>{t(`shop.rarity.${item.rarity}`)}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-[#b8ab9c]">{t(`shop.kinds.${item.kind}`)}{n ? ` · ${t("shop.owned", { n, limit: item.limit })}` : ""}</p>
                <p className="mt-1 text-[12.5px] leading-snug text-[#d9cdbf]">{t(`items.${item.id}.desc`)}</p>
                <div className="mt-auto pt-2">
                  <button type="button" onClick={() => buy(item)} disabled={!c.ok || busy !== null}
                    className="w-full rounded-lg bg-[#ee8f4a] px-3 py-1.5 text-[13px] font-medium text-[#14100c] disabled:cursor-not-allowed disabled:opacity-40">
                    {busy === item.id ? t("shop.buying") : t("shop.buy", { xp: fmt(cost) })}
                  </button>
                  {why ? <p className="mt-1 text-[11.5px] text-[#b8ab9c]">{why}</p> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- collection

function Collection({ t, inventory }: { t: T; inventory: Instance[] }) {
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of inventory) m.set(x.item_id, (m.get(x.item_id) ?? 0) + 1);
    return m;
  }, [inventory]);
  const all = GALAXY_ITEMS.filter((i) => !i.solar).sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]);
  const have = all.filter((i) => counts.has(i.id)).length;
  return (
    <Card className="p-4 sm:p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[19px] font-semibold tracking-tight">{t("shop.collectionTitle")}</h2>
        <p className="text-[13px] tabular-nums text-muted" data-testid="collection-count">{t("shop.collectionCount", { owned: have, total: all.length })}</p>
      </header>
      {(["common", "rare", "epic", "legendary"] as const).map((r) => (
        <section key={r} className="mb-4 last:mb-0" aria-label={t(`shop.rarity.${r}`)}>
          <h3 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-fg-2"><span className="size-2 rounded-full" style={{ background: RARITY_COLOR[r] }} aria-hidden="true" />{t(`shop.rarity.${r}`)}</h3>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
            {all.filter((i) => i.rarity === r).map((i) => {
              const n = counts.get(i.id) ?? 0;
              return (
                <li key={i.id} data-owned={n > 0} className="flex flex-col items-center rounded-xl border border-line bg-[#0b0a10] p-2 text-center text-[#f3e9dc]">
                  <span className={n ? "" : "opacity-25 grayscale"}><ItemArt id={`c-${i.id}`} kind={i.kind} visual={i.visual} px={48} still={!n} /></span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-tight">{t(`items.${i.id}.name`)}</span>
                  <span className="sr-only">{n ? t("shop.copies", { n }) : t("shop.notYet")}</span>
                  {n > 1 ? <span className="text-[10.5px] text-[#b8ab9c]" aria-hidden="true">{t("shop.copies", { n })}</span> : null}
                  {i.collectible && !n ? <span className="text-[10px] text-[#b8ab9c]">{t("shop.collectible")}</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------- arrange (top-down editor, autosave)

function Arrange({ t, owned, inventory, layouts, showGalaxy, isPublic, username }: {
  t: T; owned: GalaxyStepId[]; inventory: Instance[]; layouts: RewardsInitial["layouts"]; showGalaxy: boolean; isPublic: boolean; username: string;
}) {
  const available = GALAXY_LADDER.filter((s) => s.id === "starter" || owned.includes(s.id)).map((s) => s.id);
  const [galaxy, setGalaxy] = useState<GalaxyStepId>(highestStep(owned).id);
  const store = useRef(new Map(layouts.map((l) => [l.galaxy_id, { placements: l.placements, version: l.version }])));
  const cur = store.current.get(galaxy) ?? { placements: [], version: 0 };
  const [placements, setPlacements] = useState<Placement[]>(cur.placements);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(showGalaxy);
  const mapRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ id: string; pointer: number } | null>(null);
  const step = findStep(galaxy)!;
  const [nebula, accent, tint] = step.theme;
  const instName = (id: string) => { const inst = inventory.find((x) => x.id === id); return inst ? t(`items.${inst.item_id}.name`) : ""; };
  const unplaced = inventory.filter((x) => !placements.some((p) => p.id === x.id));

  const pRef = useRef(placements);
  const inFlight = useRef(false);
  const pending = useRef<{ g: GalaxyStepId; next: Placement[] } | null>(null);

  // One save at a time per tab: a newer change waits for the running save, then sends the latest layout
  // with the version the server just returned (so our own saves never look like a conflicting tab).
  const save = useCallback(async (g: GalaxyStepId, next: Placement[]) => {
    if (inFlight.current) { pending.current = { g, next }; return; }
    inFlight.current = true;
    setStatus("saving");
    const v = store.current.get(g)?.version ?? 0;
    const res = await saveGalaxyLayout(g, next, v);
    inFlight.current = false;
    if (!res.ok) { setStatus("error"); setError(res.error); pending.current = null; return; }
    store.current.set(g, { placements: next, version: res.data.version });
    setError(null);
    const p = pending.current;
    pending.current = null;
    if (p) void save(p.g, p.next); else setStatus("saved");
  }, []);

  const update = useCallback((fn: (p: Placement[]) => Placement[]) => {
    const next = fn(pRef.current);
    pRef.current = next;
    setPlacements(next);
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; void save(galaxy, next); }, 800);
  }, [save, galaxy]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function switchGalaxy(g: GalaxyStepId) {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; void save(galaxy, pRef.current); }
    setGalaxy(g);
    pRef.current = store.current.get(g)?.placements ?? [];
    setPlacements(pRef.current);
    setSelected(null);
  }

  const toMap = (e: { clientX: number; clientY: number }) => {
    const r = mapRef.current!.getBoundingClientRect();
    const c = (v: number) => Math.round(Math.max(-0.95, Math.min(0.95, v)) * 1000) / 1000;
    return { x: c(((e.clientX - r.left) / r.width) * 2 - 1), y: c(((e.clientY - r.top) / r.height) * 2 - 1) };
  };

  function place(inst: Instance) {
    const n = pRef.current.length;
    const a = n * 2.399; // golden angle spiral so new objects don't stack
    const rad = Math.min(0.8, 0.15 + 0.05 * n);
    update((p) => [...p, { id: inst.id, x: Math.round(Math.cos(a) * rad * 1000) / 1000, y: Math.round(Math.sin(a) * rad * 1000) / 1000, z: 0, scale: 1, rot: 0 }]);
    setSelected(inst.id);
  }
  const edit = (id: string, f: (p: Placement) => Placement) => update((ps) => ps.map((p) => (p.id === id ? f(p) : p)));
  const onKey = (e: React.KeyboardEvent, id: string) => {
    const d = 0.03;
    const mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (mv) {
      e.preventDefault();
      edit(id, (p) => ({ ...p, x: Math.max(-0.95, Math.min(0.95, Math.round((p.x + mv[0]) * 1000) / 1000)), y: Math.max(-0.95, Math.min(0.95, Math.round((p.y + mv[1]) * 1000) / 1000)) }));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault(); update((ps) => ps.filter((p) => p.id !== id)); setSelected(null);
    }
  };

  async function toggleShow(v: boolean) {
    setShow(v);
    const res = await setShowGalaxy(v);
    if (!res.ok) { setShow(!v); setError(res.error); }
  }

  const sel = placements.find((p) => p.id === selected) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="p-4 sm:p-5">
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 basis-64 flex-1">
            <h2 className="font-display text-[19px] font-semibold tracking-tight">{t("shop.arrangeTitle")}</h2>
            <p className="mt-1 text-[12.5px] text-muted">{t("shop.arrangeHint")}</p>
          </div>
          <div className="flex items-center gap-2">
            {available.length > 1 ? (
              <label className="flex items-center gap-1.5 text-[12.5px] text-muted">{t("shop.galaxyPick")}
                <select value={galaxy} onChange={(e) => switchGalaxy(e.target.value as GalaxyStepId)} className="h-8 rounded-lg border border-line-strong bg-ink-900 px-2 text-[13px] text-fg">
                  {available.map((g) => <option key={g} value={g}>{t(`ladder.steps.${g}`)}</option>)}
                </select>
              </label>
            ) : null}
            <span role="status" data-testid="save-status" className={`text-[12px] ${status === "error" ? "text-z-pink" : "text-muted"}`}>
              {status === "saving" ? t("shop.saving") : status === "dirty" ? t("shop.unsaved") : status === "error" ? t("shop.unsaved") : t("shop.saved")}
            </span>
          </div>
        </header>
        {error ? <div className="mb-3"><Alert tone="error">{error}</Alert></div> : null}
        <FlatOr3D
          labels={{ group: t("shop.viewGroup"), flat: t("shop.viewFlat"), d3: t("shop.view3d"), hint: t("shop.view3dHint") }}
          onChange={(m) => { if (m === "3d") setSelected(null); }}
          tilt={() => <GalaxyTilt placements={placements} inventory={inventory} nebula={nebula} tint={tint} accent={accent} prefix="t" label={t("shop.map", { galaxy: t(`ladder.steps.${galaxy}`) })} />}
          flat={
          <div ref={mapRef} role="application" aria-label={t("shop.map", { galaxy: t(`ladder.steps.${galaxy}`) })} data-testid="galaxy-map"
            className="relative mx-auto aspect-square w-full max-w-[560px] touch-none select-none overflow-hidden rounded-2xl border border-line"
            style={{ background: `radial-gradient(60% 60% at 50% 50%, ${nebula}, #07060a 75%), #07060a` }}
            onPointerDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
            <div className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: `radial-gradient(1px 1px at 20% 30%, ${tint}, transparent), radial-gradient(1px 1px at 70% 20%, ${tint}, transparent), radial-gradient(1.5px 1.5px at 40% 80%, ${tint}, transparent), radial-gradient(1px 1px at 85% 65%, ${tint}, transparent), radial-gradient(1px 1px at 10% 75%, ${tint}, transparent)` }} />
            <span className="pointer-events-none absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${accent} 40%, transparent 70%)`, boxShadow: `0 0 40px ${accent}` }} aria-hidden="true" />
            {placements.map((p) => {
              const inst = inventory.find((x) => x.id === p.id);
              const item = inst ? findItem(inst.item_id) : undefined;
              if (!item) return null;
              // Size as a share of the map, so the layout looks the same on a phone, in the editor and for visitors.
              const pct = 15 * p.scale * (0.7 + item.visual.size * 0.3);
              return (
                <button key={p.id} type="button" data-placed={inst!.item_id}
                  aria-label={instName(p.id)} aria-pressed={selected === p.id}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#ee8f4a] ${selected === p.id ? "ring-2 ring-[#ee8f4a]/80" : ""}`}
                  style={{ left: `${((p.x + 1) / 2) * 100}%`, top: `${((p.y + 1) / 2) * 100}%`, width: `${pct}%`, aspectRatio: "1", transform: `translate(-50%, -50%) rotate(${p.rot}deg)`, cursor: "grab" }}
                  onPointerDown={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { id: p.id, pointer: e.pointerId }; setSelected(p.id); }}
                  onPointerMove={(e) => { if (drag.current?.id !== p.id) return; const m = toMap(e); pRef.current = pRef.current.map((q) => (q.id === p.id ? { ...q, ...m } : q)); setPlacements(pRef.current); }}
                  onPointerUp={(e) => { if (drag.current?.id !== p.id) return; drag.current = null; const m = toMap(e); update((ps) => ps.map((q) => (q.id === p.id ? { ...q, ...m } : q))); }}
                  onKeyDown={(e) => onKey(e, p.id)} onFocus={() => setSelected(p.id)}>
                  <ItemArt id={`m-${p.id}`} kind={item.kind} visual={item.visual} fill />
                </button>
              );
            })}
          </div>
          } />
        {sel ? (
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
            <span className="mr-auto text-[13px]">{t("shop.selectedHint", { name: instName(sel.id) })}</span>
            <button type="button" className="flex h-9 items-center gap-1 rounded-lg border border-line-strong px-3 text-[13px]" onClick={() => edit(sel.id, (p) => ({ ...p, scale: Math.max(0.5, Math.round((p.scale - 0.25) * 100) / 100) }))}><Minus className="size-3.5" aria-hidden="true" />{t("shop.smaller")}</button>
            <button type="button" className="flex h-9 items-center gap-1 rounded-lg border border-line-strong px-3 text-[13px]" onClick={() => edit(sel.id, (p) => ({ ...p, scale: Math.min(2, Math.round((p.scale + 0.25) * 100) / 100) }))}><Plus className="size-3.5" aria-hidden="true" />{t("shop.bigger")}</button>
            <button type="button" className="flex h-9 items-center gap-1 rounded-lg border border-line-strong px-3 text-[13px]" onClick={() => edit(sel.id, (p) => ({ ...p, rot: p.rot >= 135 ? -180 : p.rot + 45 }))}><RotateCw className="size-3.5" aria-hidden="true" />{t("shop.turn")}</button>
            <button type="button" className="flex h-9 items-center gap-1 rounded-lg border border-z-pink/40 px-3 text-[13px] text-z-pink" onClick={() => { update((ps) => ps.filter((p) => p.id !== sel.id)); setSelected(null); }}><Trash2 className="size-3.5" aria-hidden="true" />{t("shop.remove")}</button>
          </div>
        ) : null}
      </Card>

      <div className="space-y-4">
        <Card className="p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-[14px] font-semibold">{t("shop.tray")}</h3>
            <span className="text-[12px] tabular-nums text-muted">{t("shop.placed", { n: placements.length })}</span>
          </div>
          {inventory.length === 0 ? <p className="text-[12.5px] text-muted">{t("shop.noItems")}</p>
            : unplaced.length === 0 ? <p className="text-[12.5px] text-muted">{t("shop.trayEmpty")}</p> : (
              <ul className="grid grid-cols-4 gap-2">
                {unplaced.slice(0, 40).map((inst) => {
                  const item = findItem(inst.item_id);
                  if (!item) return null;
                  return (
                    <li key={inst.id}>
                      <button type="button" onClick={() => place(inst)} aria-label={t("shop.place", { name: t(`items.${item.id}.name`) })} data-tray={item.id}
                        className="grid aspect-square w-full place-items-center rounded-xl border border-line bg-[#0b0a10] hover:border-line-strong">
                        <ItemArt id={`t-${inst.id}`} kind={item.kind} visual={item.visual} px={40} still />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
        </Card>
        <Card className="p-4">
          <h3 className="text-[14px] font-semibold">{t("shop.visitTitle")}</h3>
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-[13px]">
            <input type="checkbox" className="mt-0.5 size-4 accent-[#ee8f4a]" checked={show} onChange={(e) => toggleShow(e.target.checked)} data-testid="show-galaxy" />
            <span>{t("shop.visitToggle")}</span>
          </label>
          <p className="mt-1.5 text-[12px] text-muted">{t("shop.visitNote")}</p>
          {show && !isPublic ? <p className="mt-1.5 text-[12px] text-z-orange">{t("shop.visitPrivate")}</p> : null}
          {show ? <Link href={`/u/${username}/galaxy`} className="mt-2 inline-block text-[13px] text-violet-3 hover:underline">{t("shop.visitLink")}</Link> : null}
        </Card>
      </div>
    </div>
  );
}
