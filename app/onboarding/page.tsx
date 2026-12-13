import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import Link from "next/link";
import { getShell } from "@/lib/server/queries";
import { LogoMark } from "@/components/ui/Logo";
import { Alert } from "@/components/app/ui";
import { RewardProvider } from "@/components/app/RewardProvider";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { OnboardingWizard } from "@/components/app/onboarding/OnboardingWizard";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("onb"))("metaTitle"), robots: { index: false } };
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ edit?: string; devVerify?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const edit = sp.edit === "1";
  // Saving the answers refreshes this page from the server. A user who finished setup in the last few minutes
  // stays here so the wizard can show its last step (first focus session); anyone else goes home.
  const justFinished = user.onboarded_at && Date.now() - new Date(user.onboarded_at).getTime() < 10 * 60_000 && !user.onboarding?.skipped;
  if (user.onboarded_at && !edit && !justFinished) redirect("/app");
  const [{ focus_prefs }] = await sql<{ focus_prefs: { focus: number } }[]>`select focus_prefs from users where id = ${user.id}`;
  const initial = user.onboarding?.skipped ? {} : user.onboarding ?? {};
  const shell = await getShell(user);
  const eq = shell.equipped;
  const [t, locale] = await Promise.all([getTranslations("onb"), getLocale()]);
  return (
    <main id="main" lang={locale} className="zapp relative min-h-dvh px-4 py-10" data-theme={user.appearance} data-accent={eq.accent?.preview.accent as string | undefined}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(50%_60%_at_50%_0%,color-mix(in_srgb,var(--color-violet)_22%,transparent),transparent)]" />
      <NextIntlClientProvider>
      <RewardProvider>
        <div className="relative">
          <div className="mx-auto mb-8 flex max-w-2xl items-center gap-2.5"><LogoMark size={32} /><span className="text-[14px] font-semibold tracking-[0.22em]">ZERLAY</span>{edit ? <Link href="/app/settings#personalization" className="-mr-3 ml-auto inline-flex h-9 items-center rounded-lg px-3 text-[13px] text-muted hover:bg-fg/[0.05] hover:text-fg">{t("cancel")}</Link> : null}</div>
          {sp.devVerify ? <div className="mx-auto mb-6 max-w-2xl"><Alert tone="warning">{t.rich("devVerify", { a: (c) => <a href={sp.devVerify} className="break-all underline">{c}</a> })}</Alert></div> : null}
          <OnboardingWizard name={user.display_name} initial={initial} focusMinutes={focus_prefs?.focus ?? 25} dailyGoal={user.daily_goal} edit={edit} today={shell.today} />
        </div>
      </RewardProvider>
      </NextIntlClientProvider>
    </main>
  );
}
