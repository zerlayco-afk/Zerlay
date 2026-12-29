import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { emailConfigured } from "@/lib/server/email";
import type { Onboarding } from "@/lib/onboarding";
import { PageHeader } from "@/components/app/ui";
import { SettingsView } from "@/components/app/settings/SettingsView";
import { AccountTypeCard } from "@/components/app/settings/AccountTypeCard";
import { ParentAccessCard } from "@/components/app/settings/ParentAccessCard";
import { studentLinks } from "@/lib/server/parents";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("settings"))("title") };
}

/** The user's onboarding answers as a short summary in their language (the AI coach gets an English one). */
function summary(o: Onboarding, t: Awaited<ReturnType<typeof getTranslations<"onb">>>): string {
  const parts: string[] = [];
  if (o.role) parts.push(t("sum.role", { v: t(`role.${o.role}`) }));
  if (o.goals?.length) parts.push(t("sum.goals", { v: o.goals.join("; ") }));
  if (o.challenges?.length) parts.push(t("sum.chal", { v: o.challenges.map((c) => t(`chal.${c}`)).join(", ") }));
  if (o.priorities?.length) parts.push(t("sum.prio", { v: o.priorities.map((p) => t(`prio.${p}`)).join(", ") }));
  if (o.workDays?.length) parts.push(t("sum.days", { v: o.workDays.map((d) => t(`wd.${d}`)).join(", ") }));
  if (o.dayStart && o.dayEnd) parts.push(t("sum.day", { from: o.dayStart, to: o.dayEnd }));
  if (o.preferredHours) parts.push(t("sum.best", { v: t(`hours.${o.preferredHours}`) }));
  if (o.planStyle) parts.push(t(o.planStyle === "light" ? "sum.light" : "sum.detailed"));
  return parts.join(" ");
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const [shell, t, to, links] = await Promise.all([getShell(user), getTranslations("settings"), getTranslations("onb"), studentLinks(user.id)]);
  return (
    <>
      <PageHeader title={t("title")} />
      <AccountTypeCard current={user.account_type} />
      {user.account_type !== "parent" && !user.is_demo ? <ParentAccessCard links={JSON.parse(JSON.stringify(links))} /> : null}
      <SettingsView email={user.email} verified={!!user.email_verified_at} username={user.username} timezone={user.timezone} appearance={user.appearance} palette={user.palette ?? "momentum"} locale={user.locale}
        dailyGoal={user.daily_goal} weeklyGoal={user.weekly_goal} isPublic={user.is_public} showActivity={user.show_activity} prefs={user.notification_prefs ?? {}}
        planName={shell.plan.name} emailEnabled={emailConfigured()}
        emailPrefs={user.email_prefs ?? {}} personalizationSaved={sp.saved === "personalization"} personalization={user.onboarding && !(user.onboarding as { skipped?: boolean }).skipped && Object.keys(user.onboarding).length ? summary(user.onboarding as Onboarding, to) : ""} />
    </>
  );
}
