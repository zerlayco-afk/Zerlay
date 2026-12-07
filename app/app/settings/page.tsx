import type { Metadata } from "next";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { emailConfigured } from "@/lib/server/email";
import { describeOnboarding } from "@/lib/onboarding";
import { PageHeader } from "@/components/app/ui";
import { SettingsView } from "@/components/app/settings/SettingsView";
import { GoogleAccountCard } from "@/components/app/settings/GoogleAccountCard";
import { googleConfigured, googleLinkFor } from "@/lib/server/google";
import { asLocale } from "@/lib/i18n/messages";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; google?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const shell = await getShell(user);
  const google = await googleLinkFor(user.id);
  return (
    <>
      <PageHeader title="Settings" />
      <SettingsView email={user.email} verified={!!user.email_verified_at} username={user.username} timezone={user.timezone} appearance={user.appearance} locale={user.locale}
        dailyGoal={user.daily_goal} weeklyGoal={user.weekly_goal} isPublic={user.is_public} showActivity={user.show_activity} prefs={user.notification_prefs ?? {}}
        planName={shell.plan.name} emailEnabled={emailConfigured()}
        emailPrefs={user.email_prefs ?? {}} personalizationSaved={sp.saved === "personalization"} personalization={user.onboarding && !(user.onboarding as { skipped?: boolean }).skipped && Object.keys(user.onboarding).length ? describeOnboarding(user.onboarding) : ""} />
      {googleConfigured() || google.email ? <GoogleAccountCard locale={asLocale(user.locale)} email={google.email} hasPassword={google.hasPassword} notice={sp.google === "reset" ? "reset" : sp.google === "linked" ? "linked" : null} /> : null}
    </>
  );
}
