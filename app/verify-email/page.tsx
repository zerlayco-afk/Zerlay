import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { consumeAuthToken } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("verifyT"), robots: { index: false } };
}

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const userId = token ? await consumeAuthToken(token, "verify_email") : null;
  const t = await getTranslations("auth");
  if (userId) await sql`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${userId}`;
  return (
    <AuthCard title={userId ? t("verified") : t("invalid")}>
      {userId ? <Alert tone="success">{t("verifiedB")}</Alert> : <Alert tone="error">{t("invalidB")}</Alert>}
      <Link href="/app" className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-gradient-to-b from-violet-2 to-violet text-sm font-medium text-on-accent">{t("goApp")}</Link>
    </AuthCard>
  );
}
