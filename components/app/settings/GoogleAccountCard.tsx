import Link from "next/link";
import { Alert, Card, CardHeader } from "@/components/app/ui";
import { translator, type Locale } from "@/lib/i18n/messages";
import { GoogleUnlink } from "./GoogleUnlink";

/** Settings card: whether Google sign-in is connected, the password situation, and the notice after linking. */
export function GoogleAccountCard({ locale, email, hasPassword, notice }: { locale: Locale; email: string | null; hasPassword: boolean; notice: "linked" | "reset" | null }) {
  const t = translator(locale, "googleAuth.settings");
  return (
    <Card className="mt-5 p-5 sm:p-6" aria-labelledby="google-signin">
      <CardHeader id="google-signin" title={t("title")} />
      {notice ? <div className="mb-3"><Alert tone={notice === "reset" ? "warning" : "success"}>{t(notice === "reset" ? "resetNotice" : "linkedNotice")}</Alert></div> : null}
      <p className="text-[14px] text-fg-2">{email ? t("linked", { email }) : t("notLinked")}</p>
      {!hasPassword ? <p className="mt-2 text-[13.5px] text-muted">{t("noPassword")} <Link href="/forgot-password" className="whitespace-nowrap text-violet-3 underline underline-offset-2">{t("forgotLink")}</Link></p> : null}
      {email ? (hasPassword
        ? <div className="mt-4"><GoogleUnlink label={t("unlink")} doneText={t("unlinked")} /></div>
        : <p className="mt-2 text-[13px] text-subtle">{t("unlinkNeedsPassword")}</p>) : null}
    </Card>
  );
}
