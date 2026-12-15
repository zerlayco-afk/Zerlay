import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EyeOff } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getTier } from "@/lib/server/entitlements";
import { getEquipped } from "@/lib/server/queries";
import { getConfig, levelInfo } from "@/lib/server/config";
import { achievementGallery } from "@/lib/server/profile";
import { friendIds } from "@/lib/server/social";
import { UserAvatar, TierBadge } from "@/components/app/UserAvatar";
import { AchievementGrid } from "@/components/app/profile/AchievementGrid";
import { ReportButton } from "@/components/app/profile/ReportButton";
import { LogoMark } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Footer } from "@/components/sections/Footer";
import { Container } from "@/components/ui/Container";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { catalogText } from "@/lib/i18n/catalog";
import { levelKey } from "@/lib/i18n/locale";
import { asLocale, translator } from "@/lib/i18n/messages";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}`, robots: { index: false } };
}

export default async function PublicProfile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) notFound();
  const viewer = await getUser();
  const [u] = await sql<{ id: string; username: string; display_name: string; bio: string; is_public: boolean; show_activity: boolean; show_galaxy: boolean; xp_lifetime: number; best_streak: number; created_at: string }[]>`
    select id, username::text as username, display_name, bio, is_public, show_activity, show_galaxy, xp_lifetime, best_streak, created_at::text as created_at from users where username = ${username} and disabled_at is null and not is_demo`;
  if (!u) notFound();
  const isSelf = viewer?.id === u.id;
  const isFriend = viewer ? (await friendIds(viewer.id)).includes(u.id) : false;
  const canSee = isSelf || u.is_public || isFriend;
  const showActivity = isSelf || (canSee && u.show_activity);
  const tier = await getTier(u.id);
  const eq = await getEquipped(u.id, tier);
  const cfg = await getConfig();
  const level = levelInfo(u.xp_lifetime, cfg.levels);
  const gallery = showActivity ? await achievementGallery(u.id, tier) : null;
  const [t, tl, ta, locale] = await Promise.all([getTranslations("pub"), getTranslations("levels"), getTranslations("auth"), getLocale()]);
  const lk = levelKey(level.level, level.name);
  const levelName = lk ? tl(lk.slice("levels.".length)) : level.name;

  return (
    <NextIntlClientProvider>
    <main id="main" lang={locale} className="zapp min-h-dvh pt-10" data-theme="site">
      <Container><div>
        <div className="mb-8 flex items-center justify-between"><Link href={viewer ? "/app" : "/"} className="inline-flex items-center gap-2.5" aria-label="ZERLAY"><LogoMark size={30} /><span className="text-[14px] font-semibold tracking-[0.22em]">ZERLAY</span></Link><div className="flex items-center gap-2">{viewer ? null : <LanguageSwitch locale={locale} label={ta("lang")} />}<ThemeToggle /></div></div>
        {!canSee ? (
          <div className="rounded-2xl border border-line bg-ink-900 p-10 text-center">
            <EyeOff className="mx-auto size-8 text-subtle" />
            <h1 className="mt-4 text-xl font-semibold">{t("private")}</h1>
            <p className="mt-1 text-[14px] text-muted">{t("privateSub")}</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-ink-900 p-6">
              <UserAvatar name={u.display_name} avatar={eq.avatar?.preview} frame={eq.frame?.preview} size={88} />
              <div className="min-w-[12rem] flex-1">
                <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">{u.display_name} <TierBadge tier={tier} /></h1>
                <p className="text-[14px] text-muted">@{u.username}{eq.title ? <> · <span className="text-violet-3">{catalogText(String(eq.title.preview.text), locale)}</span></> : null}</p>
                {u.bio ? <p className="mt-2 text-[14.5px] text-fg-2">{u.bio}</p> : null}
                <div className="mt-3 overflow-hidden"><p className="-ml-3.5 flex flex-wrap text-[13px] text-fg-2"><span className="relative whitespace-nowrap pl-3.5 before:absolute before:left-[5px] before:content-['·']">{t("level", { n: level.level, name: levelName })}</span>{showActivity ? <span className="relative whitespace-nowrap pl-3.5 before:absolute before:left-[5px] before:content-['·']">{t("best", { n: u.best_streak })}</span> : null}</p></div>
              </div>
              {u.show_galaxy ? <Link href={`/u/${u.username}/galaxy`} data-testid="galaxy-link" className="inline-flex h-9 items-center rounded-xl border border-line-strong px-3 text-[13px] hover:border-violet/40">{translator(asLocale(locale), "galaxy")("visit.link")}</Link> : null}
              {viewer && !isSelf ? <ReportButton userId={u.id} /> : null}
            </div>
            {gallery ? (
              <section className="mt-8" aria-labelledby="pa">
                <h2 id="pa" className="mb-3 text-[15px] font-semibold">{t("ach", { n: gallery.items.filter((a) => a.unlockedAt).length })}</h2>
                <AchievementGrid items={gallery.items.filter((a) => a.unlockedAt)} showProgress={false} />
                {gallery.items.every((a) => !a.unlockedAt) ? <p className="text-[13.5px] text-muted">{t("noAch")}</p> : null}
              </section>
            ) : <p className="mt-6 text-[13.5px] text-muted">{t("hidden", { name: u.display_name })}</p>}
          </>
        )}
        {!viewer ? (
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet/30 bg-violet/[0.06] p-6">
            <div>
              <p className="text-[16px] font-semibold">{t("ctaTitle")}</p>
              <p className="mt-1 text-[13.5px] text-muted">{t("ctaBody")}</p>
            </div>
            <Link href="/signup" className="inline-flex h-10 items-center rounded-xl bg-gradient-to-b from-violet-2 to-violet px-4 text-sm font-medium text-on-accent">{t("cta")}</Link>
          </div>
        ) : null}
      </div></Container>
      <div className="mt-20"><Footer homePage={false} locale={locale} /></div>
    </main>
    </NextIntlClientProvider>
  );
}
