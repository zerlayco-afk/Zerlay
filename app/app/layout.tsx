import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { ensureReminders } from "@/lib/server/reminders";
import { AppShell } from "@/components/app/AppShell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | ZERLAY" }, robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.onboarded_at) redirect("/onboarding");
  await ensureReminders(user.id, user.timezone).catch((e) => console.error("[reminders]", e));
  const shell = await getShell(user);
  const eq = shell.equipped;
  return (
    <AppShell
      user={{
        name: user.display_name, username: user.username, isAdmin: user.role === "admin", xp: user.xp_balance, streak: shell.streak,
        tier: shell.tier, level: shell.level.level, levelName: shell.level.name, levelProgress: shell.level.progress, unread: shell.unread,
        verified: Boolean(user.email_verified_at),
      }}
      avatar={eq.avatar?.preview}
      frame={eq.frame?.preview}
      theme={{
        appearance: user.appearance,
        accent: eq.accent?.preview.accent as string | undefined,
        bg: eq.background?.preview.bg as string | undefined,
        compact: Boolean(eq.layout),
        confetti: true,
      }}
    >
      {children}
    </AppShell>
  );
}
