"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/app/ui";
import { clearReadNotifications, markNotificationsRead } from "@/lib/actions/notifications";

export function NotificationActions() {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <Button variant="secondary" size="sm" loading={pending} onClick={() => start(async () => { await markNotificationsRead(); router.refresh(); })}><CheckCheck className="size-3.5" />Mark all read</Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => { await clearReadNotifications(); router.refresh(); })}><Trash2 className="size-3.5" />Clear read</Button>
    </>
  );
}
