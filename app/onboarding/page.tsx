import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import Link from "next/link";
import { getShell } from "@/lib/server/queries";
import { LogoMark } from "@/components/ui/Logo";
import { Alert } from "@/components/app/ui";
import { RewardProvider } from "@/components/app/RewardProvider";
import { OnboardingWizard } from "@/components/app/onboarding/OnboardingWizard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set up ZERLAY", robots: { index: false } };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ edit?: string; devVerify?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const edit = sp.edit === "1";
  if (user.onboarded_at && !edit) redirect("/app");
  const [{ focus_prefs }] = await sql<{ focus_prefs: { focus: number } }[]>`select focus_prefs from users where id = ${user.id}`;
  const initial = user.onboarding?.skipped ? {} : user.onboarding ?? {};
  const eq = (await getShell(user)).equipped;
  return (
    <main id="main" className="zapp relative min-h-dvh px-4 py-10" data-theme={user.appearance} data-accent={eq.accent?.preview.accent as string | undefined}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(50%_60%_at_50%_0%,color-mix(in_srgb,var(--color-violet)_22%,transparent),transparent)]" />
      <RewardProvider>
        <div className="relative">
          <div className="mx-auto mb-8 flex max-w-2xl items-center gap-2.5"><LogoMark size={32} /><span className="text-[14px] font-semibold tracking-[0.22em]">ZERLAY</span>{edit ? <Link href="/app/settings#personalization" className="-mr-3 ml-auto inline-flex h-9 items-center rounded-lg px-3 text-[13px] text-muted hover:bg-fg/[0.05] hover:text-fg">Cancel</Link> : null}</div>
          {sp.devVerify ? <div className="mx-auto mb-6 max-w-2xl"><Alert tone="warning">Development mode (no email provider configured): <a href={sp.devVerify} className="break-all underline">verify your email</a></Alert></div> : null}
          <OnboardingWizard name={user.display_name} initial={initial} focusMinutes={focus_prefs?.focus ?? 25} dailyGoal={user.daily_goal} edit={edit} />
        </div>
      </RewardProvider>
    </main>
  );
}
