import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { ensureReminders } from "@/lib/server/reminders";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { levelKey } from "@/lib/i18n/locale";
import { AppShell } from "@/components/app/AppShell";
import { isPalette } from "@/lib/palettes";
import { sql } from "@/lib/server/db";
import type { FocusSession } from "@/lib/actions/focus";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | ZERLAY" }, robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.onboarded_at) redirect("/onboarding");
  await ensureReminders(user.id, user.timezone).catch((e) => console.error("[reminders]", e));
  const [shell, [focus]] = await Promise.all([
    getShell(user),
    sql<FocusSession[]>`
      select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, f.shield, now()::text as server_now
      from focus_sessions f left join tasks t on t.id = f.task_id where f.user_id = ${user.id} and f.status in ('running','paused') order by f.started_at desc limit 1`,
  ]);
  const eq = shell.equipped;
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const lk = levelKey(shell.level.level, shell.level.name);
  return (
    <NextIntlClientProvider>
    <AppShell
      locale={locale}
      focus={focus ?? null}
      user={{
        name: user.display_name, username: user.username, isAdmin: user.role === "admin", xp: user.xp_balance, streak: shell.streak,
        tier: shell.tier, level: shell.level.level, levelName: lk ? t(lk) : shell.level.name, levelProgress: shell.level.progress, unread: shell.unread,
        verified: Boolean(user.email_verified_at), accountType: user.account_type,
        guest: user.is_guest,
        demoHours: user.is_demo && user.demo_expires_at ? Math.max(1, Math.ceil((new Date(user.demo_expires_at).getTime() - Date.now()) / 3_600_000)) : null,
      }}
      avatar={eq.avatar?.preview}
      frame={eq.frame?.preview}
      theme={{
        appearance: user.appearance,
        palette: isPalette(user.palette) ? user.palette : "momentum",
        accent: eq.accent?.preview.accent as string | undefined,
        bg: eq.background?.preview.bg as string | undefined,
        compact: Boolean(eq.layout),
        confetti: true,
      }}
    >
      {children}
    </AppShell>
    </NextIntlClientProvider>
  );
}
