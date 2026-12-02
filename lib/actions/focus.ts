"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { afterActivity, awardFocusXp, emptyReward, finalizeReward, lockUser, type Reward } from "@/lib/server/engine";
import { getConfig, levelInfo } from "@/lib/server/config";
import { localDay } from "@/lib/server/time";
import { act } from "./result";

export type FocusSession = { id: string; task_id: string | null; task_title: string | null; kind: "focus" | "break"; planned_sec: number; started_at: string; paused_at: string | null; paused_sec: number; status: string; server_now: string };

async function current(userId: string) {
  const [s] = await sql<FocusSession[]>`
    select f.id, f.task_id, t.title as task_title, f.kind, f.planned_sec, f.started_at::text as started_at, f.paused_at::text as paused_at, f.paused_sec, f.status, now()::text as server_now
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
});

export async function startFocus(input: z.input<typeof StartInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = StartInput.parse(input);
    if (d.taskId) {
      const [t] = await sql`select 1 from tasks where id = ${d.taskId} and user_id = ${u.id}`;
      if (!t) throw new ActionError("Task not found.");
    }
    // Only one live session at a time: close any previous one without counting it.
    await sql`update focus_sessions set status = 'abandoned', ended_at = now() where user_id = ${u.id} and status in ('running','paused')`;
    await sql`insert into focus_sessions (user_id, task_id, kind, planned_sec, local_day) values (${u.id}, ${d.taskId ?? null}, ${d.kind}, ${Math.max(60, d.minutes * 60)}, ${localDay(u.timezone)})`;
    revalidatePath("/app/focus");
    return current(u.id);
  });
}

export async function pauseFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'paused', paused_at = now() where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status = 'running'`;
    return current(u.id);
  });
}

export async function resumeFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'running', paused_sec = paused_sec + extract(epoch from now() - paused_at)::int, paused_at = null
              where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status = 'paused'`;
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
 * Completes a session the user confirms. Counted time is measured on the server and capped
 * at the planned length (+10%), so leaving a timer running can't inflate stats. Sessions of at least
 * the configured minimum earn XP, up to a daily limit.
 */
export async function completeFocus(id: string) {
  return act<{ reward: Reward; minutes: number }>(async () => {
    const u = await actionUser();
    const sid = z.uuid().parse(id);
    const out = await sql.begin(async (tx) => {
      const user = await lockUser(tx, u.id);
      const [s] = await tx<{ kind: string; planned_sec: number; elapsed: number; task_id: string | null }[]>`
        select kind, planned_sec, task_id,
          greatest(0, extract(epoch from now() - started_at)::int - paused_sec - coalesce(extract(epoch from now() - paused_at)::int, 0)) as elapsed
        from focus_sessions where id = ${sid} and user_id = ${u.id} and status in ('running','paused') for update`;
      if (!s) throw new ActionError("This session has already ended.");
      const actual = Math.min(s.elapsed, Math.round(s.planned_sec * 1.1));
      await tx`update focus_sessions set status = 'completed', ended_at = now(), actual_sec = ${actual}, paused_at = null where id = ${sid}`;
      const reward = emptyReward();
      if (s.kind === "focus" && actual >= 60) {
        const today = localDay(user.timezone);
        const cfg = await getConfig();
        const lvl = levelInfo(user.xp_lifetime, cfg.levels).level;
        if (s.task_id) await tx`update tasks set time_spent_sec = time_spent_sec + ${actual} where id = ${s.task_id} and user_id = ${u.id}`;
        await tx`insert into activity_days (user_id, day, focus_seconds) values (${u.id}, ${today}, ${actual})
                 on conflict (user_id, day) do update set focus_seconds = activity_days.focus_seconds + ${actual}`;
        await awardFocusXp(tx, u.id, sid, actual, s.planned_sec, today, reward);
        await afterActivity(tx, user, today, reward);
        await finalizeReward(tx, u.id, lvl, reward);
      }
      return { reward, minutes: Math.round(actual / 60) };
    });
    revalidatePath("/app", "layout");
    return out;
  });
}

export async function abandonFocus(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update focus_sessions set status = 'abandoned', ended_at = now(), paused_at = null where id = ${z.uuid().parse(id)} and user_id = ${u.id} and status in ('running','paused')`;
    revalidatePath("/app/focus");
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
