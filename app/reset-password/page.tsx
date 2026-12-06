import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("resetT"), robots: { index: false } };
}

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("resetT")} footer={<Link href="/login" className="text-violet-3 hover:underline">{t("back")}</Link>}>
      {token ? <ResetForm token={token} /> : <Alert tone="error">{t("noToken")}</Alert>}
    </AuthCard>
  );
}
