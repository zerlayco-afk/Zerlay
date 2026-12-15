"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { finishFocusSession, settleExpiredFocus, type Reward } from "@/lib/server/engine";
import { localDay } from "@/lib/server/time";
import { act } from "./result";

export type FocusSession = { id: string; task_id: string | null; task_title: string | null; kind: "focus" | "break"; planned_sec: number; started_at: string; paused_at: string | null; paused_sec: number; status: string; shield?: boolean; server_now: string };

async function current(userId: string) {
  const [s] = await sql<FocusSession[]>`
    select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, f.shield, now()::text as server_now
    from focus_sessions f left join tasks t on t.id = f.task_id
    where f.user_id = ${userId} and f.status in ('running','paused') order by f.started_at desc limit 1`;
  return s ?? null;
}

export async function getActiveFocus() {
  return act(async () => current((await actionUser()).id));
}

const StartInput = z.object({
  minutes: z.coerce.number().int().min(1, "Sessions are at least 1 minute.").max(240, "Sessions are at most 4 hours."),
  kind: z.enum(["focus", "break"]).default("focus"),
  taskId: z.uuid().nullable().optional(),
  shield: z.boolean().default(false),
});

export async function startFocus(input: z.input<typeof StartInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = StartInput.parse(input);
    if (d.taskId) {
      const [t] = await sql`select 1 from tasks where id = ${d.taskId} and user_id = ${u.id}`;
      if (!t) throw new ActionError("Task not found.");
    }
    // Only one live session at a time. A previous session whose timer already ran out is paid first;
    // one still running is discarded without counting.
    await settleExpiredFocus(u.id);
    await sql`update focus_sessions set status = 'abandoned', ended_at = now() where user_id = ${u.id} and status in ('running','paused')`;
    // active_pings = 0 turns on the anti-idle check for this session (see focusPing).
    await sql`insert into focus_sessions (user_id, task_id, kind, planned_sec, local_day, active_pings, shield)
      values (${u.id}, ${d.taskId ?? null}, ${d.kind}, ${Math.max(60, d.minutes * 60)}, ${localDay(u.timezone)}, 0, ${d.kind === "focus" && d.shield})`;
    revalidatePath("/app", "layout");
    return current(u.id);
  });
}

/**
 * "Tab active" signal, sent by the timer about once a minute while the page is visible. The server
 * counts at most one signal per 50 seconds and only while the session is running, so sending more
 * often (or from several tabs) never adds more.
 */
export async function focusPing(id: string) {
  return act(async () => {
    const u = await actionUser();
    const rows = await sql`update focus_sessions set active_pings = coalesce(active_pings, 0) + 1, last_ping_at = now()
      where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status = 'running' and active_pings is not null
        and (last_ping_at is null or last_ping_at < now() - interval '50 seconds') returning active_pings`;
    return { counted: rows.length > 0 };
  });
}

export async function pauseFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'paused', paused_at = now() where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status = 'running'`;
    revalidatePath("/app", "layout");
    return current(u.id);
  });
}

export async function resumeFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'running', paused_sec = paused_sec + extract(epoch from now() - paused_at)::int, paused_at = null
              where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status = 'paused'`;
    revalidatePath("/app", "layout");
    return current(u.id);
  });
}

export async function extendFocus(id: string, minutes: number) {
  return act(async () => {
    const u = await actionUser();
    const m = z.coerce.number().int().min(1).max(60).parse(minutes);
    await sql`update focus_sessions set planned_sec = least(planned_sec + ${m * 60}, 14400) where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status in ('running','paused')`;
    return current(u.id);
  });
}

/**
 * Ends the user's session. The server decides everything: a focus session whose full timer ran pays
 * its tier XP once; one ended early logs its time without XP. Called automatically when the timer hits zero.
 */
export async function completeFocus(id: string, auto = false) {
  return act<{ reward: Reward; minutes: number; finished: boolean; xp: number } | { notYet: number }>(async () => {
    const u = await actionUser();
    const sid = z.uuid().parse(id);
    const out = await sql.begin((tx) => finishFocusSession(tx, u.id, sid, { onlyIfFinished: z.boolean().parse(auto) }));
    if (!out) throw new ActionError("This session has already ended.");
    if ("notYet" in out) return out;
    revalidatePath("/app", "layout");
    return out;
  });
}

export async function abandonFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'abandoned', ended_at = now(), paused_at = null where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status in ('running','paused')`;
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function saveFocusPrefs(input: { focus: number; short: number; long: number; sound?: boolean }) {
  return act(async () => {
    const u = await actionUser();
    const d = z.object({ focus: z.coerce.number().int().min(5).max(180), short: z.coerce.number().int().min(1).max(30), long: z.coerce.number().int().min(5).max(60), sound: z.boolean().default(false) }).parse(input);
    await sql`update users set focus_prefs = ${sql.json(d)} where id = ${u.id}`;
    revalidatePath("/app/focus");
    return null;
  });
}
