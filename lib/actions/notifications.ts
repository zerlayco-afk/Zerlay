"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/server/db";
import { actionUser } from "@/lib/server/auth";
import { act } from "./result";

export type NotificationRow = { id: string; type: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };

export async function listNotifications(limit = 20) {
  return act(async () => {
    const u = await actionUser();
    return sql<NotificationRow[]>`
      select id::text as id, type, title, body, link, read_at::text as read_at, created_at::text as created_at
      from notifications where user_id = ${u.id} order by created_at desc limit ${Math.min(Math.max(limit, 1), 100)}`;
  });
}

export async function markNotificationsRead(ids?: string[]) {
  return act(async () => {
    const u = await actionUser();
    if (ids?.length) await sql`update notifications set read_at = now() where user_id = ${u.id} and id = any(${ids.map(Number)}) and read_at is null`;
    else await sql`update notifications set read_at = now() where user_id = ${u.id} and read_at is null`;
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function clearReadNotifications() {
  return act(async () => {
    const u = await actionUser();
    await sql`delete from notifications where user_id = ${u.id} and read_at is not null`;
    revalidatePath("/app/notifications");
    return null;
  });
}
