import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeOff } from "lucide-react";
import { getLocale } from "next-intl/server";
import { getUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { friendIds } from "@/lib/server/social";
import { loadInventory, loadLayouts, ownedGalaxies } from "@/lib/server/galaxy";
import { findItem, GALAXY_ITEMS } from "@/lib/game/galaxy-items";
import { findStep, highestStep } from "@/lib/game/rewards";
import { asLocale, translator } from "@/lib/i18n/messages";
import { LogoMark } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Container } from "@/components/ui/Container";
import { ItemArt } from "@/components/app/galaxy/ItemArt";
import { FlatOr3DData } from "@/components/app/galaxy/GalaxyTilt";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username} · Galaxy`, robots: { index: false, follow: false } };
}

/**
 * Read-only visit to someone's galaxy. Shown only when the owner turned on "Show my galaxy" AND the
 * profile is visible to the viewer (public, or a friend). Demo and disabled accounts are never shown.
 * The owner can always preview their own page.
 */
export default async function GalaxyVisit({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) notFound();
  const viewer = await getUser();
  const [u] = await sql<{ id: string; username: string; display_name: string; is_public: boolean; show_galaxy: boolean }[]>`
    select id, username::text as username, display_name, is_public, show_galaxy from users where username = ${username} and disabled_at is null and not is_demo`;
  if (!u) notFound();
  const isSelf = viewer?.id === u.id;
  const isFriend = viewer && !isSelf ? (await friendIds(viewer.id)).includes(u.id) : false;
  const canSee = isSelf || (u.show_galaxy && (u.is_public || isFriend));
  const locale = asLocale(await getLocale());
  const t = translator(locale, "galaxy");

  let body: React.ReactNode;
  if (!canSee) {
    body = (
      <div className="rounded-2xl border border-line bg-ink-900 p-10 text-center" data-testid="galaxy-hidden">
        <EyeOff className="mx-auto size-8 text-subtle" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold">{t("visit.hidden")}</h1>
        <p className="mt-1 text-[14px] text-muted">{t("visit.hiddenSub")}</p>
      </div>
    );
  } else {
    const [owned, inventory, layouts] = await Promise.all([ownedGalaxies(sql, u.id), loadInventory(sql, u.id), loadLayouts(sql, u.id)]);
    const top = highestStep(owned);
    const layout = layouts.find((l) => l.galaxy_id === top.id) ?? layouts.find((l) => l.placements.length) ?? null;
    const step = findStep(layout?.galaxy_id ?? top.id)!;
    const [nebula, accent, tint] = step.theme;
    const kinds = new Set(inventory.map((x) => x.item_id));
    body = (
      <>
        {isSelf && !u.show_galaxy ? <p className="mb-3 rounded-xl border border-z-orange/30 bg-z-orange/[0.07] px-4 py-3 text-[13.5px]">{t("visit.selfOff")}</p> : null}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-semibold tracking-tight">{t("visit.title", { name: u.display_name })}</h1>
            <p className="mt-1 text-[13.5px] text-muted">{t(`ladder.steps.${step.id}`)} · ×{top.multiplier} · {t("visit.objects", { n: kinds.size, total: GALAXY_ITEMS.length })}</p>
          </div>
          <Link href={`/u/${u.username}`} className="text-[13.5px] text-violet-3 hover:underline">{t("visit.back")}</Link>
        </div>
        <FlatOr3DData
          labels={{ group: t("shop.viewGroup"), flat: t("shop.viewFlat"), d3: t("shop.view3d"), hint: t("shop.view3dHintVisit") }}
          tilt={{ placements: layout?.placements ?? [], inventory: inventory.map((x) => ({ id: x.id, item_id: x.item_id })), nebula, tint, accent, prefix: "vt", label: t("shop.map", { galaxy: t(`ladder.steps.${step.id}`) }) }}
          flat={<>
        <div data-testid="visit-map" role="img" aria-label={t("shop.map", { galaxy: t(`ladder.steps.${step.id}`) })}
          className="relative mx-auto aspect-square w-full max-w-[640px] overflow-hidden rounded-2xl border border-line"
          style={{ background: `radial-gradient(60% 60% at 50% 50%, ${nebula}, #07060a 75%), #07060a` }}>
          <div className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: `radial-gradient(1px 1px at 20% 30%, ${tint}, transparent), radial-gradient(1px 1px at 70% 20%, ${tint}, transparent), radial-gradient(1.5px 1.5px at 40% 80%, ${tint}, transparent), radial-gradient(1px 1px at 85% 65%, ${tint}, transparent)` }} />
          <span className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: `radial-gradient(circle, #fff 0%, ${accent} 40%, transparent 70%)`, boxShadow: `0 0 40px ${accent}` }} aria-hidden="true" />
          {(layout?.placements ?? []).map((p) => {
            const inst = inventory.find((x) => x.id === p.id);
            const item = inst ? findItem(inst.item_id) : undefined;
            if (!item) return null;
            const pct = 15 * p.scale * (0.7 + item.visual.size * 0.3);
            return (
              <span key={p.id} data-placed={item.id} className="absolute" style={{ left: `${((p.x + 1) / 2) * 100}%`, top: `${((p.y + 1) / 2) * 100}%`, width: `${pct}%`, aspectRatio: "1", transform: `translate(-50%, -50%) rotate(${p.rot}deg)` }}>
                <ItemArt id={`v-${p.id}`} kind={item.kind} visual={item.visual} fill />
              </span>
            );
          })}
          {!layout?.placements.length ? <p className="absolute inset-x-0 bottom-6 text-center text-[13.5px] text-[#d9cdbf]">{t("visit.empty")}</p> : null}
        </div>
          </>} />
      </>
    );
  }

  return (
    <main id="main" lang={locale} className="zapp min-h-dvh pb-16 pt-10" data-theme="site">
      <Container><div>
        <div className="mb-8 flex items-center justify-between">
          <Link href={viewer ? "/app" : "/"} className="inline-flex items-center gap-2.5" aria-label="ZERLAY"><LogoMark size={30} /><span className="text-[14px] font-semibold tracking-[0.22em]">ZERLAY</span></Link>
          <ThemeToggle />
        </div>
        {body}
      </div></Container>
    </main>
  );
}
