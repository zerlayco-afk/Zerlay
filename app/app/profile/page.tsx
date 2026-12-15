import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { catalogText } from "@/lib/i18n/catalog";
import { fmtNum, intlLocale, levelKey } from "@/lib/i18n/locale";
import Link from "next/link";
import { Flame, CheckCircle2, Timer, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { achievementGallery, levelHistory } from "@/lib/server/profile";
import { getConfig } from "@/lib/server/config";
import { Card, CardHeader, PageHeader, ProgressBar } from "@/components/app/ui";
import { UserAvatar, TierBadge } from "@/components/app/UserAvatar";
import { Icon } from "@/components/app/Icon";
import { AchievementGrid } from "@/components/app/profile/AchievementGrid";
import { EditProfile } from "@/components/app/profile/EditProfile";
import { fmtDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("prof"))("title") };
}

export default async function ProfilePage() {
  const user = await requireUser();
  const shell = await getShell(user);
  const cfg = await getConfig();
  const [{ items, stats }, levels] = await Promise.all([achievementGallery(user.id, shell.tier), levelHistory(user.id, cfg.levels)]);
  const nextLevel = cfg.levels.find((l) => l.level === shell.level.level + 1);
  const eq = shell.equipped;
  const unlocked = items.filter((a) => a.unlockedAt).length;
  const [t, tl, locale] = await Promise.all([getTranslations("prof"), getTranslations(), getLocale()]);
  const loc = intlLocale(locale);
  const num = (n: number) => fmtNum(n, locale);
  const lv = (n: number, name: string) => { const k = levelKey(n, name); return k ? tl(k) : name; };
  return (
    <>
      <PageHeader title={t("title")} actions={<><Link href={`/u/${user.username}`} className="inline-flex h-10 items-center rounded-xl border border-line-strong px-4 text-sm text-fg-2 hover:bg-fg/[0.05]">{t("viewPublic")}</Link><EditProfile name={user.display_name} username={user.username} bio={user.bio} /></>} />
      <Card className="mb-6 flex flex-wrap items-center gap-5 p-6">
        <UserAvatar name={user.display_name} avatar={eq.avatar?.preview} frame={eq.frame?.preview} size={84} />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">{user.display_name} <TierBadge tier={shell.tier} />
            {eq.badge ? <span className="grid size-6 place-items-center rounded-lg" style={{ color: String(eq.badge.preview.color) }} title={catalogText(eq.badge.name, locale)}><Icon name={String(eq.badge.preview.icon)} className="size-4" /></span> : null}
          </h2>
          <p className="text-[13.5px] text-muted">@{user.username}{eq.title ? <> · <span className="text-violet-3">{catalogText(String(eq.title.preview.text), locale)}</span></> : null}</p>
          {user.bio ? <p className="mt-2 max-w-xl text-[14px] text-fg-2">{user.bio}</p> : null}
          <div className="mt-4">
            <div className="flex justify-between text-[12.5px]"><span>{t("levelLine", { n: shell.level.level, name: lv(shell.level.level, shell.level.name) })}</span><span className="text-muted">{t("lifetime", { xp: num(user.xp_lifetime) })}</span></div>
            <ProgressBar value={shell.level.progress * 100} className="mt-1.5" label={t("levelProgress")} />
          </div>
        </div>
      </Card>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
        {[
          [CheckCircle2, t("sTasks"), num(stats.tasks_completed), "text-z-green"],
          [Flame, t("sStreak"), t("days", { n: stats.best_streak }), "text-z-orange"],
          [Timer, t("sFocus"), stats.focus_seconds < 3600 ? t("min", { n: Math.round(stats.focus_seconds / 60) }) : t("h", { n: (Math.round(stats.focus_seconds / 360) / 10).toLocaleString(loc) }), "text-z-pink"],
          [Trophy, t("sAch"), `${unlocked}/${items.length}`, "text-yellow-500"],
          [Zap, t("sBalance"), num(user.xp_balance), "text-violet-3"],
        ].map(([I, l, v, c]) => {
          const C = I as typeof Flame;
          return <Card key={l as string} className="p-4"><p className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted"><C className={`size-3.5 shrink-0 ${c}`} /><span className="truncate">{l as string}</span></p><p className="mt-1.5 text-lg font-semibold tabular-nums">{v as string}</p></Card>;
        })}
      </div>
      <section id="achievements" aria-labelledby="ach-h" className="scroll-mt-24">
        <CardHeader id="ach-h" title={t("ach")} subtitle={t("achSub")} />
        <AchievementGrid items={items} />
      </section>
      <section aria-labelledby="lvl-h" className="mt-8">
        <CardHeader id="lvl-h" title={t("lvlH")} subtitle={nextLevel ? t("next", { n: nextLevel.level, name: lv(nextLevel.level, nextLevel.name), xp: num(nextLevel.xp) }) : t("top")} />
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]"><span>{t("levelLine", { n: 1, name: lv(1, cfg.levels[0]?.name ?? "") })}</span><span className="text-[12.5px] text-muted">{t("joined", { date: fmtDate(user.created_at, user.timezone, loc) })}</span></li>
          {levels.map((l) => (
            <li key={l.level} className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]"><span>{t("levelLine", { n: l.level, name: lv(l.level, l.name) })}</span><span className="text-[12.5px] text-muted">{t("reached", { date: fmtDate(l.reachedAt, user.timezone, loc) })}</span></li>
          ))}
        </ol>
      </section>
      <section className="mt-8 flex flex-wrap gap-3 text-[13.5px]">
        <Link href="/app/store?cat=rewards&tab=owned" className="text-violet-3 hover:underline">{t("inv")}</Link>
        <Link href="/app/xp" className="text-violet-3 hover:underline">{t("xpH")}</Link>
        <Link href="/app/focus" className="text-violet-3 hover:underline">{t("focusH")}</Link>
      </section>
    </>
  );
}
