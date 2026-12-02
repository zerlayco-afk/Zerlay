"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { actionUser } from "@/lib/server/auth";
import { CHALLENGES, HOURS, PRIORITIES, ROLES } from "@/lib/onboarding";
import { act } from "./result";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:00.");
const ids = <T extends readonly { id: string }[]>(list: T) => z.enum(list.map((x) => x.id) as [string, ...string[]]);

const Input = z.object({
  role: ids(ROLES).optional(),
  goals: z.array(z.string().trim().min(2).max(120)).max(3).default([]),
  challenges: z.array(ids(CHALLENGES)).max(7).default([]),
  workDays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  dayStart: time.optional(),
  dayEnd: time.optional(),
  preferredHours: ids(HOURS).optional(),
  priorities: z.array(ids(PRIORITIES)).max(3, "Pick up to 3 priorities.").default([]),
  planStyle: z.enum(["light", "detailed"]).optional(),
  focusMinutes: z.coerce.number().int().min(5).max(180).optional(),
  dailyGoal: z.coerce.number().int().min(1).max(20).optional(),
});

export async function saveOnboarding(input: z.input<typeof Input>) {
  return act(async () => {
    const u = await actionUser();
    const d = Input.parse(input);
    const { focusMinutes, dailyGoal, ...answers } = d;
    await sql`
      update users set
        onboarding = ${sql.json(answers as never)},
        onboarded_at = coalesce(onboarded_at, now()),
        daily_goal = ${dailyGoal ?? u.daily_goal},
        focus_prefs = case when ${focusMinutes ?? null}::int is null then focus_prefs else jsonb_set(focus_prefs, '{focus}', to_jsonb(${focusMinutes ?? 25}::int)) end
      where id = ${u.id}`;
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function skipOnboarding() {
  return act(async () => {
    const u = await actionUser();
    await sql`update users set onboarding = ${sql.json({ skipped: true })}, onboarded_at = coalesce(onboarded_at, now()) where id = ${u.id}`;
    revalidatePath("/app", "layout");
    return null;
  });
}
