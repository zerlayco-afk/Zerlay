import "server-only";
import type { Db } from "./db";
import { notificationEnabled, type NotificationType } from "@/lib/notification-types";

/** Creates an in-app notification if the user hasn't turned that type off. dedupeKey prevents repeats. */
export async function notify(
  db: Db,
  userId: string,
  n: { type: NotificationType; title: string; body?: string; link?: string; dedupeKey?: string },
) {
  const [u] = await db<{ notification_prefs: Record<string, boolean> }[]>`select notification_prefs from users where id = ${userId}`;
  if (!u || !notificationEnabled(u.notification_prefs, n.type)) return;
  await db`
    insert into notifications (user_id, type, title, body, link, dedupe_key)
    values (${userId}, ${n.type}, ${n.title}, ${n.body ?? ""}, ${n.link ?? null}, ${n.dedupeKey ?? null})
    on conflict (user_id, dedupe_key) do nothing`;
}
