"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/app/ui";
import { clearReadNotifications, markNotificationsRead } from "@/lib/actions/notifications";

export function NotificationActions() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const t = useTranslations("notif");
  return (
    <>
      <Button variant="secondary" size="sm" loading={pending} onClick={() => start(async () => { await markNotificationsRead(); router.refresh(); })}><CheckCheck className="size-3.5" />{t("markAll")}</Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => { await clearReadNotifications(); router.refresh(); })}><Trash2 className="size-3.5" />{t("clear")}</Button>
    </>
  );
}
