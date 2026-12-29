import "server-only";
import { sql } from "./db";
import { notify } from "./notify";
import { ensureReminders } from "./reminders";
import { appUrl, emailConfigured, sendEmail } from "./email";
import { addDays, localDay, weekStart } from "./time";
import { settleExpiredFocus, settleFocusBets } from "./engine";
import { cleanupDemoAccounts } from "./demo";
import { cleanupGuestAccounts } from "./guest";

const BATCH = 500;

/** Pending checkouts nobody finished within 24 hours. */
async function expireOrders() {
  const r = await sql`update payment_orders set status = 'expired', updated_at = now() where status = 'pending' and created_at < now() - interval '24 hours' returning id`;
  return r.length;
}

/** Prepaid plans past their end date move to Free (access already stops at the end date; this tidies the status and tells the user). */
async function endPrepaidPlans() {
  const rows = await sql<{ user_id: string; tier: string }[]>`
    update subscriptions set status = 'expired', updated_at = now()
    where provider in ('sandbox','epoint','pasha') and status = 'active' and current_period_end < now()
    returning user_id, tier`;
  for (const r of rows) {
    await notify(sql, r.user_id, { type: "subscription", title: "Your plan has ended", body: "You’re on Free now. Your XP, achievements and rewards are kept. Renew any time from the pricing page.", link: "/pricing", dedupeKey: `ended:${r.user_id}:${localDay("UTC")}` });
  }
  return rows.length;
}

/** Three days before a prepaid plan ends: in-app notice plus an email (once per period). */
async function renewalReminders() {
  const rows = await sql<{ user_id: string; email: string; display_name: string; tier: string; current_period_end: Date }[]>`
    select s.user_id, u.email, u.display_name, s.tier, s.current_period_end from subscriptions s join users u on u.id = s.user_id
    where s.provider in ('sandbox','epoint','pasha') and s.status = 'active' and s.tier <> 'free'
      and s.current_period_end between now() and now() + interval '3 days'
      and s.renewal_reminded_for is distinct from s.current_period_end and u.disabled_at is null
    limit ${BATCH}`;
  let emailed = 0;
  for (const r of rows) {
    const when = r.current_period_end.toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });
    const plan = r.tier[0].toUpperCase() + r.tier.slice(1);
    await notify(sql, r.user_id, { type: "subscription", title: `Your ${plan} plan ends on ${when}`, body: "Prepaid plans don’t renew automatically. Extend it from the pricing page to keep your features.", link: "/pricing", dedupeKey: `renew:${r.user_id}:${r.current_period_end.toISOString()}` });
    const sent = await sendEmail(r.email, `Your ZERLAY ${plan} plan ends on ${when}`,
      `Hi ${r.display_name},\n\nYour prepaid ${plan} plan ends on ${when}. It doesn't renew automatically, so nothing will be charged.\n\nTo keep your ${plan} features, extend it here: ${appUrl("/pricing")}\n\nIf you do nothing, you'll move to the Free plan and keep all your XP, achievements and rewards.\n\nZERLAY`);
    if (sent.sent) emailed++;
    await sql`update subscriptions set renewal_reminded_for = current_period_end where user_id = ${r.user_id}`;
  }
  return { reminded: rows.length, emailed };
}

/** Deadline and overdue reminders for recently active users, so they appear on time even if the app isn't opened. */
async function taskReminders() {
  const users = await sql<{ id: string; timezone: string }[]>`
    select distinct u.id, u.timezone from users u join tasks t on t.user_id = u.id
    where u.disabled_at is null and u.last_active_day >= current_date - 30 and t.status = 'pending' and t.parent_id is null and t.due_date <= current_date + 1
    limit ${BATCH}`;
  for (const u of users) await ensureReminders(u.id, u.timezone);
  return users.length;
}

/**
 * Monday summary of last week, only for users who kept "Weekly summary" switched on (Settings →
 * Email preferences) and were active in the last 30 days. Nothing is sent without an email provider.
 */
async function weeklyEmails(force = false) {
  const today = localDay("UTC");
  if (!force && new Date(`${today}T12:00:00Z`).getUTCDay() !== 1) return { skipped: "not Monday" };
  if (!emailConfigured()) return { skipped: "email provider not configured (RESEND_API_KEY)" };
  const thisMonday = weekStart(today);
  const from = addDays(thisMonday, -7), to = addDays(thisMonday, -1);
  const users = await sql<{ id: string; email: string; display_name: string; current_streak: number }[]>`
    select id, email, display_name, current_streak from users
    where disabled_at is null and coalesce((email_prefs->>'weekly_summary')::boolean, true) and email_verified_at is not null
      and last_active_day >= current_date - 30 and (weekly_email_sent_for is null or weekly_email_sent_for < ${thisMonday})
    limit ${BATCH}`;
  let sent = 0;
  for (const u of users) {
    const [s] = await sql<{ tasks: number; xp: number; focus_min: number; days: number }[]>`
      select coalesce(sum(tasks_completed), 0)::int as tasks, coalesce(sum(xp_earned), 0)::int as xp,
        (coalesce(sum(focus_seconds), 0) / 60)::int as focus_min, count(*) filter (where tasks_completed > 0 or focus_seconds > 0)::int as days
      from activity_days where user_id = ${u.id} and day between ${from} and ${to}`;
    const body = s.days === 0
      ? `Hi ${u.display_name},\n\nLast week was quiet, and that's okay. One small task today is enough to restart your momentum.\n\nOpen ZERLAY: ${appUrl("/app")}\n\n`
      : `Hi ${u.display_name},\n\nYour week (${from} to ${to}):\n• ${s.tasks} tasks completed\n• ${s.xp} XP earned\n• ${s.focus_min} minutes of focus\n• Active on ${s.days} of 7 days\n• Current streak: ${u.current_streak} days\n\nPlan this week: ${appUrl("/app/coach")}\n\n`;
    const r = await sendEmail(u.email, "Your ZERLAY week in review", `${body}You can turn these emails off in Settings → Email preferences: ${appUrl("/app/settings")}\n\nZERLAY`);
    if (r.sent) {
      sent++;
      await sql`update users set weekly_email_sent_for = ${thisMonday} where id = ${u.id}`;
    }
  }
  return { candidates: users.length, sent };
}

async function cleanup() {
  const [s, t, r] = await Promise.all([
    sql`delete from sessions where expires_at < now() returning 1`,
    sql`delete from auth_tokens where expires_at < now() - interval '1 day' returning 1`,
    sql`delete from rate_limits where window_start < now() - interval '2 days' returning 1`,
  ]);
  return { sessions: s.length, tokens: t.length, rateLimits: r.length };
}

/** Runs every daily job. Each job is isolated so one failure doesn't stop the others. */
export async function runDaily(opts: { forceWeekly?: boolean } = {}) {
  const [run] = await sql<{ id: string }[]>`insert into cron_runs (job) values ('daily') returning id::text as id`;
  const jobs: [string, () => Promise<unknown>][] = [
    ["expireOrders", expireOrders], ["endPrepaidPlans", endPrepaidPlans], ["renewalReminders", renewalReminders],
    ["taskReminders", taskReminders], ["settleFocus", () => settleExpiredFocus()], ["settleBets", settleFocusBets], ["weeklyEmails", () => weeklyEmails(opts.forceWeekly)], ["cleanupDemos", cleanupDemoAccounts], ["cleanupGuests", cleanupGuestAccounts], ["cleanup", cleanup],
  ];
  const summary: Record<string, unknown> = {};
  let ok = true;
  for (const [name, fn] of jobs) {
    try {
      summary[name] = await fn();
    } catch (e) {
      ok = false;
      summary[name] = { error: e instanceof Error ? e.message : String(e) };
      console.error(`[cron] ${name} failed`, e);
    }
  }
  await sql`update cron_runs set finished_at = now(), ok = ${ok}, summary = ${sql.json(summary as never)} where id = ${run.id}`;
  return { ok, summary };
}
