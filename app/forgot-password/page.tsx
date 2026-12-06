import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("forgotT"), robots: { index: false } };
}

export default async function ForgotPage() {
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("forgotT")} subtitle={t("forgotS")} footer={<Link href="/login" className="text-violet-3 hover:underline">{t("back")}</Link>}>
      <ForgotForm />
    </AuthCard>
  );
}
