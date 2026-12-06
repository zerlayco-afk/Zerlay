import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("loginT"), robots: { index: false } };
}

export default async function LoginPage() {
  const current = await getUser();
  if (current && !current.is_demo) redirect("/app");
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("loginH")} subtitle={t("loginS")} footer={<>{t("newTo")} <Link href="/signup" className="font-medium text-violet-3 hover:underline">{t("createFree")}</Link><span className="mx-1.5 text-subtle">·</span><Link href="/demo" className="font-medium text-violet-3 hover:underline">{t("demo")}</Link></>}>
      <LoginForm />
    </AuthCard>
  );
}
