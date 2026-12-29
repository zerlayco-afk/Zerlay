"use client";

import { fmtNum } from "@/lib/i18n/locale";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, LayoutGrid, Volume2, VolumeX, X, Sparkles, Timer } from "lucide-react";
import {
  GALAXY_CATALOG, checkStep, cheapestAffordable, cheapestNext, dustLevel, findObject, nextStepCost, progress, starPhase, starWarmth,
  type GalaxyLevel, type GalaxyTuning,
} from "@/lib/game/galaxy";
import { advanceGalaxyObject } from "@/lib/actions/galaxy";
import { makeT, type MessageTree, type T } from "@/lib/i18n/t";
import { Alert, Card, ProgressBar, Pill } from "@/components/app/ui";
import { GalaxyArt, StarArt } from "./GalaxyArt";
import { GalaxyRewards, type RewardsInitial } from "./GalaxyRewards";
import { SolarSystem } from "@/components/app/planets/SolarSystem";
import type { Quality } from "./engine";

const GalaxyScene = dynamic(() => import("./GalaxyScene").then((m) => m.GalaxyScene), { ssr: false });

export type GalaxyInitial = {
  levels: Record<string, GalaxyLevel>;
  balance: number;
  streak: number;
  daysSinceActive: number | null;
  tuning: Required<GalaxyTuning>;
};

type QualityPref = "auto" | Quality;
type View = "3d" | "2d";

const store = {
  get(k: string) { try { return localStorage.getItem(`zerlay.galaxy.${k}`); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(`zerlay.galaxy.${k}`, v); } catch { /* private mode */ } },
};

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

/** Rough device class. Low gets the 2D view by default; the user can still switch. */
function detectQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 4;
  const cores = nav.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (mem <= 2 || cores <= 2) return "low";
  if (coarse || window.innerWidth < 768 || mem <= 4) return "medium";
  return "high";
}

function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.09;
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.1, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(at); o.stop(at + 1);
    });
    setTimeout(() => ctx.close(), 1800);
  } catch { /* audio not available */ }
}

export function GalaxyView({ initial, rewards, messages, locale }: { initial: GalaxyInitial; rewards?: RewardsInitial; messages: MessageTree; locale: string }) {
  const t = useMemo(() => makeT(messages), [messages]);
  const router = useRouter();
  const [levels, setLevels] = useState(initial.levels);
  const [balance, setBalance] = useState(initial.balance);
  const [shown, setShown] = useState(initial.balance); // animated counter
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("2d");
  const [webgl, setWebgl] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPref>("auto");
  const [autoQuality, setAutoQuality] = useState<Quality>("medium");
  const [sound, setSound] = useState(false);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; cost: number; key: number } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<{ id: string; n: number } | null>(null);
  const trigger = useRef<HTMLElement | null>(null);

  // Server refreshes (router.refresh) bring the authoritative state back in.
  useEffect(() => { setLevels(initial.levels); setBalance(initial.balance); }, [initial.levels, initial.balance]);

  // Decide the view after mount (the server always renders the 2D view, which also works without JS).
  useEffect(() => {
    const gl = hasWebGL();
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const auto = detectQuality();
    const qp = (store.get("quality") as QualityPref | null) ?? "auto";
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get("quality") as QualityPref | null;
    const vParam = params.get("view") as View | null;
    const pref = qParam && ["auto", "low", "medium", "high"].includes(qParam) ? qParam : qp;
    const eff = pref === "auto" ? auto : pref;
    const stored = store.get("view") as View | null;
    let v: View = gl && !rm && eff !== "low" ? "3d" : "2d";
    if (stored === "2d" || stored === "3d") v = stored;
    if (vParam === "2d" || vParam === "3d") v = vParam;
    if (!gl) v = "2d";
    setWebgl(gl); setReduced(rm); setAutoQuality(auto); setQualityPref(pref); setView(v);
    setSound(store.get("sound") === "1");
  }, []);

  const quality: Quality = qualityPref === "auto" ? autoQuality : qualityPref;

  useEffect(() => {
    if (view !== "3d" || ready) return;
    const id = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(id);
  }, [view, ready]);

  // Animated XP counter (instant with reduced motion)
  useEffect(() => {
    if (reduced || shown === balance) { setShown(balance); return; }
    const from = shown, to = balance, start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      setShown(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [balance, reduced]);

  const dust = dustLevel(initial.daysSinceActive, initial.tuning);
  const warmth = starWarmth(initial.streak, dust);
  const phase = starPhase(initial.streak);
  const prog = progress(levels, initial.tuning);
  const affordable = cheapestAffordable(levels, balance, initial.tuning);
  const next = cheapestNext(levels, initial.tuning);
  const fmt = (n: number) => fmtNum(n, locale);

  const open = useCallback((id: string | null) => {
    if (id && document.activeElement instanceof HTMLElement && !document.activeElement.closest("[data-galaxy-panel]")) trigger.current = document.activeElement;
    setError(null);
    setSelected(id);
  }, []);
  const close = useCallback(() => {
    setSelected(null);
    setError(null);
    const el = trigger.current;
    trigger.current = null;
    if (el && document.contains(el)) el.focus();
  }, []);

  async function advance(id: string) {
    setBusy(true);
    setError(null);
    const res = await advanceGalaxyObject(id);
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    const { level, cost, balance: nb } = res.data;
    setLevels((l) => ({ ...l, [id]: level as GalaxyLevel }));
    setBalance(nb);
    setCelebrate({ id, n: Date.now() });
    setFlashId(id);
    setTimeout(() => setFlashId(null), 1400);
    setToast({ text: level === 1 ? t("restoredToast") : t("upgradedToast"), cost, key: Date.now() });
    setTimeout(() => setToast(null), 3200);
    if (sound) chime();
    router.refresh();
  }

  function switchView(v: View) { setView(v); store.set("view", v); if (v === "3d") { setReady(false); setSlow(false); } }
  function changeQuality(q: QualityPref) { setQualityPref(q); store.set("quality", q); setReady(false); }
  function toggleSound() { const s = !sound; setSound(s); store.set("sound", s ? "1" : "0"); }

  let hint: string;
  if (prog.masteredAll) hint = t("allMastered");
  else if (prog.complete) hint = t("allRestored");
  else if (affordable) hint = t("affordableHint", { name: t(`objects.${affordable.id}.name`) });
  else hint = t("nextHint", { xp: fmt(Math.max(0, (next?.cost ?? 0) - balance)) });

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-5" data-galaxy-view={view} lang={locale}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 hidden max-w-xl text-[14px] text-muted sm:block">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t("view3d") + " / " + t("viewList")} className="flex rounded-xl border border-line-strong p-0.5">
            <button type="button" onClick={() => switchView("3d")} disabled={!webgl} aria-pressed={view === "3d"}
              className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] sm:min-h-0 disabled:opacity-40 ${view === "3d" ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>
              <Box className="size-4" aria-hidden="true" />{t("view3d")}
            </button>
            <button type="button" onClick={() => switchView("2d")} aria-pressed={view === "2d"}
              className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] sm:min-h-0 ${view === "2d" ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>
              <LayoutGrid className="size-4" aria-hidden="true" />{t("viewList")}
            </button>
          </div>
          {view === "3d" ? (
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              <span className="sr-only sm:not-sr-only">{t("quality")}</span>
              <select value={qualityPref} onChange={(e) => changeQuality(e.target.value as QualityPref)} className="rounded-lg border border-line-strong bg-transparent px-2 py-1.5 text-[13px] text-fg">
                <option value="auto">{t("qualityAuto")}</option>
                <option value="low">{t("qualityLow")}</option>
                <option value="medium">{t("qualityMedium")}</option>
                <option value="high">{t("qualityHigh")}</option>
              </select>
            </label>
          ) : null}
          <button type="button" onClick={toggleSound} aria-pressed={sound} className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl sm:min-h-0 sm:min-w-0 border border-line-strong px-3 py-1.5 text-[13px] text-fg-2">
            {sound ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}<span className="sr-only sm:not-sr-only">{sound ? t("soundOn") : t("soundOff")}</span>
          </button>
        </div>
      </div>

      <Card className={`grid gap-4 p-4 ${view === "3d" ? "order-2 sm:order-none" : ""} sm:grid-cols-[auto_1fr] sm:items-center sm:gap-x-8 sm:p-5`}>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-violet/12 text-violet-3"><Sparkles className="size-5" aria-hidden="true" /></span>
          <div>
            <p className="font-display text-[24px] font-semibold tabular-nums leading-none" aria-live="polite">{t("balance", { xp: fmt(shown) })}</p>
            <p className="mt-1 text-[12.5px] text-muted">{hint}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex justify-between text-[12.5px]"><span className="text-fg-2">{t("progressRestored")}</span><span className="tabular-nums text-muted">{t("progressCount", { done: prog.restored, total: prog.count })}</span></div>
            <ProgressBar value={prog.restoredPct * 100} label={t("progressRestored")} />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[12.5px]"><span className="text-fg-2">{t("progressMastered")}</span><span className="tabular-nums text-muted">{t("progressCount", { done: prog.mastered, total: prog.count })}</span></div>
            <ProgressBar value={prog.masteredPct * 100} tone="orange" label={t("progressMastered")} />
          </div>
        </div>
        <p className="flex items-start gap-2 border-t border-line pt-3 text-[13px] text-fg-2 sm:col-span-2"><span className="mt-[5px] size-2 shrink-0 rounded-full bg-[#f5b43c] shadow-[0_0_8px_#f5b43c]" aria-hidden="true" /><span>
          {t(`star.${phase}`)}{dust > 0 ? " " + (dust < 0.5 ? t("dust.light") : t("dust.heavy")) : ""}</span>
        </p>
      </Card>

      {!webgl ? <Alert>{t("noWebgl")}</Alert> : null}

      {view === "3d" ? (
        <div className="order-1 space-y-3 sm:order-none">
          <div className="relative h-[56dvh] min-h-[340px] overflow-hidden sm:h-[60dvh] sm:min-h-[380px] rounded-2xl border border-line bg-[#07060a]">
            <GalaxyScene
              key={quality} celebrate={celebrate} nameOf={(id) => (id === "star" ? t("star.name") : t(`objects.${id}.name`))} quality={quality} reducedMotion={reduced} levels={levels} warmth={warmth} dust={dust}
              selected={selected} onSelect={open} onReady={() => setReady(true)} onError={() => { setWebgl(false); setView("2d"); }}
            />
            {!ready ? (
              <div className="absolute inset-0 grid place-items-center bg-[#07060a] text-center" role="status">
                <div>
                  <span className="mx-auto block size-10 animate-[spin-slow_2.4s_linear_infinite] rounded-full border-2 border-violet/30 border-t-violet" aria-hidden="true" />
                  <p className="mt-4 text-[14px] text-[#f3e9dc]">{t("loading")}</p>
                  {slow ? <p className="mx-auto mt-1 max-w-xs text-[12.5px] text-[#b8ab9c]">{t("loadingSlow")}</p> : null}
                </div>
              </div>
            ) : null}
          </div>
          <nav aria-label={t("list.title")} className="min-w-0 max-w-full">
            <ul className="relative flex max-w-full gap-2 overflow-x-auto px-1 pb-1 [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-28px),transparent)] [scrollbar-width:none]">
              <li><button type="button" onClick={() => open("star")} aria-pressed={selected === "star"} className={chip(selected === "star")}>{t("star.name")}</button></li>
              {GALAXY_CATALOG.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => open(o.id)} aria-pressed={selected === o.id} className={chip(selected === o.id)}>
                    <span className={`size-2 rounded-full ${(levels[o.id] ?? 0) >= 1 ? "bg-violet" : "bg-fg/25"}`} aria-hidden="true" />
                    {t(`objects.${o.id}.name`)}
                    <span className="sr-only">, {t(`state.${stateKey(levels[o.id] ?? 0)}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      ) : (
        <div className="order-2 sm:order-none">
          <CardsView t={t} levels={levels} balance={balance} tuning={initial.tuning} phase={phase} streak={initial.streak} flashId={flashId} fmt={fmt} onOpen={open} />
        </div>
      )}

      {/* On a phone the Solar System comes before the object list; on wider screens it follows the galaxy. */}
      {rewards ? (
        <div className={view === "3d" ? "order-3 sm:order-none" : "order-1 sm:order-none"}>
          <SolarSystem t={t} ownedIds={rewards.inventory.map((i) => i.item_id)} prices={rewards.itemPrices} fmt={fmt} />
        </div>
      ) : null}

      {rewards ? (
        <div className={view === "3d" ? "order-4 sm:order-none" : "order-3 sm:order-none"}>
          <GalaxyRewards t={t} initial={rewards} balance={balance} setBalance={setBalance} fmt={fmt} />
        </div>
      ) : null}

      {selected && typeof document !== "undefined" ? createPortal(
        <div lang={locale}><Panel id={selected} t={t} levels={levels} balance={balance} tuning={initial.tuning} phase={phase} streak={initial.streak} dust={dust}
          busy={busy} error={error} fmt={fmt} onClose={close} onAdvance={advance} /></div>,
        document.querySelector(".zapp") ?? document.body,
      ) : null}

      {toast && typeof document !== "undefined" ? createPortal(
        <div key={toast.key} role="status" className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4">
          <div className="animate-[pop-in_.35s_ease-out] rounded-2xl border border-violet/40 bg-ink-900 px-5 py-3 text-center shadow-2xl">
            <p className="font-display text-[17px] font-semibold">{toast.text}</p>
            <p className="text-[13px] tabular-nums text-muted">−{fmt(toast.cost)} XP</p>
          </div>
        </div>,
        document.querySelector(".zapp") ?? document.body,
      ) : null}
    </div>
  );
}

const chip = (on: boolean) => `flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] ${on ? "border-violet/50 bg-violet/12 text-fg" : "border-line-strong text-fg-2 hover:text-fg"}`;
const stateKey = (l: GalaxyLevel) => (l >= 2 ? "upgraded" : l >= 1 ? "restored" : "dormant");

type Shared = { t: T; levels: Record<string, GalaxyLevel>; balance: number; tuning: Required<GalaxyTuning>; phase: ReturnType<typeof starPhase>; streak: number; fmt: (n: number) => string };

function CardsView({ t, levels, balance, tuning, phase, streak, flashId, fmt, onOpen }: Shared & { flashId: string | null; onOpen: (id: string) => void }) {
  const groups: { key: "small" | "medium" | "large" }[] = [{ key: "small" }, { key: "medium" }, { key: "large" }];
  return (
    <section aria-label={t("list.title")} className="space-y-4">
      <p className="text-[12.5px] text-muted">{t("view2dNote")}</p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="galaxy-objects">
        <li>
          <button type="button" onClick={() => onOpen("star")} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-fg/[0.02] p-3 text-left hover:border-line-strong">
            <StarArt phase={phase} size={64} />
            <span className="min-w-0">
              <span className="block font-medium">{t("star.name")}</span>
              <span className="block text-[12.5px] text-muted">{t("kind.star")} · {t("star.streak", { n: streak })}</span>
            </span>
          </button>
        </li>
        {groups.flatMap(({ key }) => GALAXY_CATALOG.filter((o) => o.size === key)).map((o) => {
          const l = levels[o.id] ?? 0;
          const cost = nextStepCost(o, l, tuning);
          return (
            <li key={o.id}>
              <button type="button" onClick={() => onOpen(o.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left hover:border-line-strong ${l >= 1 ? "border-violet/25 bg-violet/[0.04]" : "border-line bg-fg/[0.02]"} ${flashId === o.id ? "animate-[pop-in_.6s_ease-out]" : ""}`}>
                <GalaxyArt obj={o} level={l} size={64} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t(`objects.${o.id}.name`)}</span>
                  <span className="block text-[12.5px] text-muted">{t(`kind.${o.kind}`)} · {t(`state.${stateKey(l)}`)}</span>
                  {cost != null ? (
                    <span className={`mt-1 block text-[12.5px] tabular-nums ${cost <= balance ? "text-fg-2" : "text-muted"}`}>{fmt(cost)} XP</span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Panel({ id, t, levels, balance, tuning, phase, streak, dust, busy, error, fmt, onClose, onAdvance }: Shared & {
  id: string; dust: number; busy: boolean; error: string | null; onClose: () => void; onAdvance: (id: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const obj = id === "star" ? null : findObject(id);
  const level = (obj ? levels[obj.id] ?? 0 : 0) as GalaxyLevel;
  const check = obj ? checkStep(obj.id, level, balance, tuning) : null;

  return (
    <aside data-galaxy-panel="" role="dialog" aria-modal="false" aria-labelledby="galaxy-panel-title"
      className="fixed inset-x-0 bottom-0 z-50 max-h-[78dvh] animate-[pop-in_.2s_ease-out] overflow-y-auto rounded-t-3xl border-t border-line-strong bg-ink-900 p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-2xl lg:inset-x-auto lg:bottom-auto lg:right-6 lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:w-[380px] lg:rounded-2xl lg:border">
      <div className="flex items-start gap-3">
        {obj ? <GalaxyArt obj={obj} level={level} size={64} /> : <StarArt phase={phase} size={64} />}
        <div className="min-w-0 flex-1">
          <h2 id="galaxy-panel-title" ref={heading} tabIndex={-1} className="font-display text-[20px] font-semibold !outline-none">
            {obj ? t(`objects.${obj.id}.name`) : t("star.name")}
          </h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Pill>{obj ? t(`kind.${obj.kind}`) : t("kind.star")}</Pill>
            {obj ? <Pill tone={level >= 1 ? "orange" : "neutral"}>{t(`state.${stateKey(level)}`)}</Pill> : null}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-9 place-items-center rounded-full border border-line-strong text-muted hover:text-fg"><X className="size-4" /></button>
      </div>

      {obj ? (
        <div className="mt-4 space-y-3 text-[14px]">
          <p className="text-fg-2">{t(`stateDesc.${stateKey(level)}`)}</p>
          <p className="text-muted">{t(`objects.${obj.id}.story`)}</p>
          {level >= 1 ? (
            <figure className="rounded-xl border border-violet/25 bg-violet/[0.05] px-3 py-2">
              <figcaption className="text-[11.5px] uppercase tracking-wide text-muted">{t("residentTitle")}</figcaption>
              <blockquote className="mt-0.5 text-fg-2"><q>{t(`residents.${obj.id}`)}</q></blockquote>
            </figure>
          ) : null}
          {error ? <Alert tone="error">{error}</Alert> : null}
          {check && !check.ok && check.reason === "maxed" ? (
            <p className="rounded-xl border border-line px-3 py-2.5 text-center text-fg-2">{t("action.maxed")}</p>
          ) : check ? (
            <div className="space-y-2">
              <button type="button" disabled={!check.ok || busy} onClick={() => onAdvance(obj.id)} aria-describedby={!check.ok ? "galaxy-need" : undefined}
                className="w-full rounded-xl bg-gradient-to-r from-violet-deep to-violet-2 px-4 py-3 text-[15px] font-semibold text-on-accent disabled:cursor-not-allowed disabled:bg-none disabled:bg-fg/[0.07] disabled:text-muted disabled:ring-1 disabled:ring-line-strong">
                {busy ? t("action.working") : level === 0 ? t("action.restore", { xp: fmt(check.cost ?? 0) }) : t("action.upgrade", { xp: fmt(check.cost ?? 0) })}
              </button>
              {!check.ok && check.reason === "not-enough-xp" ? (
                <>
                  <p id="galaxy-need" className="text-[13px] text-muted">{t("action.needMore", { xp: fmt(check.missing ?? 0) })}</p>
                  <Link href="/app/focus" className="flex items-center justify-center gap-1.5 rounded-xl border border-line-strong px-4 py-2.5 text-[14px] text-fg-2 hover:text-fg">
                    <Timer className="size-4" aria-hidden="true" />{t("action.startFocus")}
                  </Link>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 space-y-3 text-[14px]">
          <p className="text-fg-2">{t(`star.${phase}`)}</p>
          <p className="text-muted">{t("star.streak", { n: streak })}</p>
          {dust > 0 ? <p className="text-muted">{dust < 0.5 ? t("dust.light") : t("dust.heavy")}</p> : null}
          <p className="text-muted">{t("star.howTo")}</p>
          <Link href="/app/focus" className="flex items-center justify-center gap-1.5 rounded-xl border border-line-strong px-4 py-2.5 text-[14px] text-fg-2 hover:text-fg">
            <Timer className="size-4" aria-hidden="true" />{t("action.startFocus")}
          </Link>
        </div>
      )}
    </aside>
  );
}
