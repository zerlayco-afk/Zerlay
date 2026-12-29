import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("loginT"), description: t("loginD") };
}

export default async function LoginPage() {
  const current = await getUser();
  if (current && !current.is_demo && !current.is_guest) redirect("/app");
  const [t, locale] = await Promise.all([getTranslations("auth"), getLocale()]);
  return (
    <AuthCard title={t("loginH")} subtitle={t("loginS")} footer={<>{t("newTo")} <Link href="/signup" className="font-medium text-violet-3 hover:underline">{t("createFree")}</Link><span className="mx-1.5 text-subtle">·</span><Link href={`/demo?lang=${locale}`} className="font-medium text-violet-3 hover:underline">{t("demo")}</Link></>}>
      <LoginForm />
    </AuthCard>
  );
}
