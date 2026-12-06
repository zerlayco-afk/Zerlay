import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { DemoStart } from "@/components/demo/DemoStart";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("demoMeta"), description: t("demoDesc") };
}

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations("auth");
  const POINTS = [t("p1"), t("p2"), t("p3"), t("p4")];
  return (
    <AuthCard title={t("demoT")} subtitle={t("demoS")}
      footer={<>{t("keep")} <Link href="/signup" className="font-medium text-violet-3 hover:underline">{t("createFree")}</Link></>}>
      {error ? <div className="mb-4"><Alert tone="warning">{error === "limit" ? t("limit") : t("busy")}</Alert></div> : null}
      <ul className="mb-6 space-y-2.5 text-[14px] text-fg-2">
        {POINTS.map((p) => <li key={p} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" />{p}</li>)}
      </ul>
      <DemoStart />
      <p className="mt-4 text-center text-[12.5px] text-muted">{t("deleted")}</p>
      <p className="mt-1.5 text-center text-[12.5px]"><Link href="/demo/tour" className="whitespace-nowrap text-fg-2 underline underline-offset-2 hover:text-fg">{t("tour")}</Link></p>
    </AuthCard>
  );
}
