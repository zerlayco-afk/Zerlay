import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { DemoStart } from "@/components/demo/DemoStart";
import { Alert } from "@/components/app/ui";
import { demoAvailable } from "@/lib/server/demo";
import { hasDatabase } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("demoMeta"), description: t("demoDesc") };
}

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // No database configured at all (e.g. a fresh deploy): the browser-only tour is the demo.
  if (!hasDatabase()) redirect(`/demo/tour?lang=${await getLocale()}`);
  const { error } = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("auth"), getLocale()]);
  const tour = `/demo/tour?lang=${locale}`;
  const POINTS = [t("p1"), t("p2"), t("p3"), t("p4")];
  const live = await demoAvailable();
  return (
    <AuthCard title={t("demoT")} subtitle={t("demoS")}
      footer={<>{t("keep")} <Link href="/signup" className="font-medium text-violet-3 hover:underline">{t("createFree")}</Link></>}>
      {error && live ? <div className="mb-4"><Alert tone="warning">{error === "limit" ? t("limit") : t("busy")}</Alert></div> : null}
      <ul className="mb-6 space-y-2.5 text-[14px] text-fg-2">
        {POINTS.map((p) => <li key={p} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" />{p}</li>)}
      </ul>
      {live ? <DemoStart /> : (
        <>
          <div className="mb-4"><Alert tone="info">{t("unavailable")}</Alert></div>
          <a href={tour} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet text-[15px] font-medium text-on-accent shadow-[0_8px_24px_-10px_var(--color-violet)] transition hover:brightness-110">{t("openTour")}</a>
        </>
      )}
      {live ? <p className="mt-4 text-center text-[12.5px] text-muted">{t("deleted")}</p> : null}
      {live ? <p className="mt-1.5 text-center text-[12.5px]"><Link href={tour} className="whitespace-nowrap text-fg-2 underline underline-offset-2 hover:text-fg">{t("tour")}</Link></p> : null}
    </AuthCard>
  );
}
