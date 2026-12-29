"use server";

import { PALETTE_IDS } from "@/lib/palettes";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/i18n/messages";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { isValidTimezone } from "@/lib/server/time";
import { NOTIFICATION_TYPES } from "@/lib/notification-types";
import { act } from "./result";
import { DASHBOARD_WIDGETS } from "@/lib/dashboard-widgets";


export async function setHiddenWidgets(hidden: string[]) {
  return act(async () => {
    const u = await actionUser();
    const clean = z.array(z.enum(DASHBOARD_WIDGETS)).max(DASHBOARD_WIDGETS.length).parse(hidden);
    await sql`update users set dashboard_widgets = ${sql.json(clean)} where id = ${u.id}`;
    revalidatePath("/app");
    return null;
  });
}

const ProfileInput = z.object({
  displayName: z.string().trim().min(1, "Enter your name.").max(40),
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,24}$/, "Usernames use 3–24 letters, numbers or underscores."),
  bio: z.string().trim().max(200, "Keep your bio under 200 characters.").default(""),
});

export async function updateProfile(input: z.input<typeof ProfileInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = ProfileInput.parse(input);
    try {
      await sql`update users set display_name = ${d.displayName}, username = ${d.username}, bio = ${d.bio} where id = ${u.id}`;
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new ActionError("That username is taken.");
      throw e;
    }
    revalidatePath("/app", "layout");
    return null;
  });
}

const PrefsInput = z.object({
  timezone: z.string().refine(isValidTimezone, "Choose a valid timezone."),
  locale: z.enum(["en", "az", "ru"]).default("en"),
  appearance: z.enum(["dark", "light", "system"]),
  palette: z.enum(PALETTE_IDS).optional(),
  dailyGoal: z.coerce.number().int().min(1).max(20),
  weeklyGoal: z.coerce.number().int().min(1).max(100),
});

export async function updatePreferences(input: z.input<typeof PrefsInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = PrefsInput.parse(input);
    await sql`update users set timezone = ${d.timezone}, locale = ${d.locale}, appearance = ${d.appearance}, palette = coalesce(${d.palette ?? null}, palette), daily_goal = ${d.dailyGoal}, weekly_goal = ${d.weeklyGoal} where id = ${u.id}`;
    // Mirror the language in a cookie so signed-out pages (login, reset) use it too.
    (await cookies()).set(LOCALE_COOKIE, d.locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function updatePrivacy(input: { isPublic: boolean; showActivity: boolean }) {
  return act(async () => {
    const u = await actionUser();
    const d = z.object({ isPublic: z.boolean(), showActivity: z.boolean() }).parse(input);
    await sql`update users set is_public = ${d.isPublic}, show_activity = ${d.showActivity} where id = ${u.id}`;
    revalidatePath("/app", "layout");
    return null;
  });
}

export async function updateNotificationPrefs(prefs: Record<string, boolean>) {
  return act(async () => {
    const u = await actionUser();
    const ids = NOTIFICATION_TYPES.map((t) => t.id) as string[];
    const clean = Object.fromEntries(Object.entries(prefs).filter(([k, v]) => ids.includes(k) && typeof v === "boolean"));
    await sql`update users set notification_prefs = ${sql.json(clean)} where id = ${u.id}`;
    revalidatePath("/app/settings");
    return null;
  });
}

export async function deleteAccount(confirmUsername: string) {
  return act(async () => {
    const u = await actionUser();
    if (confirmUsername.trim().toLowerCase() !== u.username.toLowerCase()) throw new ActionError("Type your username exactly to confirm.");
    const [s] = await sql<{ provider: string; status: string }[]>`select provider, status from subscriptions where user_id = ${u.id}`;
    if (s?.provider === "stripe" && ["active", "trialing", "past_due"].includes(s.status)) {
      throw new ActionError("Cancel your paid subscription first (Subscription page), then delete your account.");
    }
    await sql`delete from users where id = ${u.id}`;
    return null;
  });
}

export async function updateEmailPrefs(input: { weeklySummary: boolean; productUpdates: boolean }) {
  return act(async () => {
    const u = await actionUser();
    const d = z.object({ weeklySummary: z.boolean(), productUpdates: z.boolean() }).parse(input);
    await sql`update users set email_prefs = ${sql.json({ weekly_summary: d.weeklySummary, product_updates: d.productUpdates })} where id = ${u.id}`;
    revalidatePath("/app/settings");
    return null;
  });
}

/** Switch the account type (dashboard and menu). "parent" is set only by linking to a student. */
export async function setAccountType(type: "student" | "teacher" | "personal") {
  return act(async () => {
    const u = await actionUser();
    const t = z.enum(["student", "teacher", "personal"]).parse(type);
    await sql`update users set account_type = ${t} where id = ${u.id}`;
    revalidatePath("/app", "layout");
    return null;
  });
}
