import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { emailConfigured } from "@/lib/server/email";
import { describeOnboarding } from "@/lib/onboarding";
import { PageHeader } from "@/components/app/ui";
import { SettingsView } from "@/components/app/settings/SettingsView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("settings"))("title") };
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const [shell, t] = await Promise.all([getShell(user), getTranslations("settings")]);
  return (
    <>
      <PageHeader title={t("title")} />
      <SettingsView email={user.email} verified={!!user.email_verified_at} username={user.username} timezone={user.timezone} appearance={user.appearance} locale={user.locale}
        dailyGoal={user.daily_goal} weeklyGoal={user.weekly_goal} isPublic={user.is_public} showActivity={user.show_activity} prefs={user.notification_prefs ?? {}}
        planName={shell.plan.name} emailEnabled={emailConfigured()}
        emailPrefs={user.email_prefs ?? {}} personalizationSaved={sp.saved === "personalization"} personalization={user.onboarding && !(user.onboarding as { skipped?: boolean }).skipped && Object.keys(user.onboarding).length ? describeOnboarding(user.onboarding) : ""} />
    </>
  );
}
