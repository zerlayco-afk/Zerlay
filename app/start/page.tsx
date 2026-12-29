import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getUser } from "@/lib/server/auth";
import { hasDatabase } from "@/lib/server/db";
import { AuthCard } from "@/components/auth/AuthCard";
import { GuestStart } from "@/components/guest/GuestStart";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("guestT"), robots: { index: false } };
}

/** "Start free": opens the focus timer straight away as a guest. Sign-up comes later, when it's needed. */
export default async function StartPage() {
  if (!hasDatabase()) redirect("/signup");
  if (await getUser()) redirect("/app/focus");
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("guestT")} subtitle={t("guestS")}
      footer={<>{t("guestHave")} <Link href="/login" className="font-medium text-violet-3 hover:underline">{t("signIn")}</Link></>}>
      <GuestStart />
      <p className="mt-4 text-center text-[12.5px] text-muted">{t("guestNote")}</p>
    </AuthCard>
  );
}
