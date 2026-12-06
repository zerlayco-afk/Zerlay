import "server-only";
import { sql } from "./db";
import { addDays, weekStart } from "./time";

export async function analytics(userId: string, tz: string, today: string, days: number, locale = "en-GB") {
  const from = addDays(today, -(days - 1));
  const [
    [summary], perDay, [focus], weekdays, xpDays, [challenges], byPriority, byDifficulty, byProject, [hours], [weeks], [months], projects, activity, [month],
  ] = await Promise.all([
    sql<{ completed: number; pending: number; overdue: number; due_total: number; due_done: number; avg_hours: number | null; on_time: number; with_due: number }[]>`
      select
        count(*) filter (where status = 'completed' and completed_day between ${from} and ${today})::int as completed,
        count(*) filter (where status = 'pending')::int as pending,
        count(*) filter (where status = 'pending' and due_date < ${today})::int as overdue,
        count(*) filter (where due_date between ${from} and ${today})::int as due_total,
        count(*) filter (where due_date between ${from} and ${today} and status = 'completed')::int as due_done,
        avg(extract(epoch from completed_at - created_at) / 3600) filter (where status = 'completed' and completed_day between ${from} and ${today}) as avg_hours,
        count(*) filter (where status = 'completed' and completed_day between ${from} and ${today} and due_date is not null and completed_day <= due_date)::int as on_time,
        count(*) filter (where status = 'completed' and completed_day between ${from} and ${today} and due_date is not null)::int as with_due
      from tasks where user_id = ${userId} and parent_id is null`,
    sql<{ day: string; n: number }[]>`
      select completed_day::text as day, count(*)::int as n from tasks
      where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${from} and ${today} group by completed_day`,
    sql<{ sec: number; sessions: number }[]>`
      select coalesce(sum(actual_sec), 0)::int as sec, count(*)::int as sessions from focus_sessions
      where user_id = ${userId} and kind = 'focus' and status = 'completed' and local_day between ${from} and ${today}`,
    sql<{ dow: number; n: number }[]>`
      select extract(isodow from completed_day)::int as dow, count(*)::int as n from tasks
      where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${from} and ${today} group by 1`,
    sql<{ day: string; xp: number }[]>`
      select (created_at at time zone ${tz})::date::text as day, sum(amount)::int as xp from xp_transactions
      where user_id = ${userId} and amount > 0 and created_at >= (${from}::date - 1) group by 1`,
    sql<{ joined: number; completed: number; expired: number }[]>`
      select count(*)::int as joined, count(*) filter (where status in ('completed','claimed'))::int as completed, count(*) filter (where status = 'expired')::int as expired
      from challenge_participants where user_id = ${userId} and window_start >= ${from}`,
    sql<{ key: string; n: number }[]>`select priority as key, count(*)::int as n from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${from} and ${today} group by 1`,
    sql<{ key: string; n: number }[]>`select difficulty as key, count(*)::int as n from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${from} and ${today} group by 1`,
    sql<{ key: string; n: number }[]>`
      select coalesce(p.name, 'No project') as key, count(*)::int as n from tasks t left join projects p on p.id = t.project_id
      where t.user_id = ${userId} and t.parent_id is null and t.status = 'completed' and t.completed_day between ${from} and ${today} group by 1 order by 2 desc limit 6`,
    sql<{ hour: number | null }[]>`
      select extract(hour from completed_at at time zone ${tz})::int as hour from tasks
      where user_id = ${userId} and status = 'completed' and completed_day between ${from} and ${today}
      group by 1 order by count(*) desc limit 1`,
    sql<{ this_week: number; last_week: number; focus_this: number; focus_last: number }[]>`
      select
        (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day >= ${weekStart(today)}) as this_week,
        (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and completed_day between ${addDays(weekStart(today), -7)} and ${addDays(weekStart(today), -1)}) as last_week,
        (select coalesce(sum(actual_sec),0)::int / 60 from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and local_day >= ${weekStart(today)}) as focus_this,
        (select coalesce(sum(actual_sec),0)::int / 60 from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and local_day between ${addDays(weekStart(today), -7)} and ${addDays(weekStart(today), -1)}) as focus_last`,
    sql<{ this_month: number; last_month: number }[]>`
      select
        (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and date_trunc('month', completed_day) = date_trunc('month', ${today}::date)) as this_month,
        (select count(*)::int from tasks where user_id = ${userId} and parent_id is null and status = 'completed' and date_trunc('month', completed_day) = date_trunc('month', ${today}::date) - interval '1 month') as last_month`,
    sql<{ id: string; name: string; color: string | null; total: number; done: number; completed_at: string | null }[]>`
      select p.id::text as id, p.name, p.color, p.completed_at::text as completed_at,
        (select count(*)::int from tasks t where t.project_id = p.id and t.parent_id is null) as total,
        (select count(*)::int from tasks t where t.project_id = p.id and t.parent_id is null and t.status = 'completed') as done
      from projects p where p.user_id = ${userId} and (p.archived_at is null or p.completed_at >= ${from}::date)
      order by p.completed_at nulls first, p.created_at desc limit 8`,
    sql<{ day: string; tasks: number; focus_min: number }[]>`
      select day::text as day, tasks_completed as tasks, (focus_seconds / 60)::int as focus_min from activity_days
      where user_id = ${userId} and day between ${from} and ${today}`,
    sql<{ xp: number; focus_min: number; projects: number; active_days: number; xp_last: number }[]>`
      select
        (select coalesce(sum(amount), 0)::int from xp_transactions where user_id = ${userId} and amount > 0 and date_trunc('month', created_at at time zone ${tz}) = date_trunc('month', ${today}::date)) as xp,
        (select coalesce(sum(amount), 0)::int from xp_transactions where user_id = ${userId} and amount > 0 and date_trunc('month', created_at at time zone ${tz}) = date_trunc('month', ${today}::date) - interval '1 month') as xp_last,
        (select coalesce(sum(actual_sec), 0)::int / 60 from focus_sessions where user_id = ${userId} and kind = 'focus' and status = 'completed' and date_trunc('month', local_day) = date_trunc('month', ${today}::date)) as focus_min,
        (select count(*)::int from projects where user_id = ${userId} and completed_at is not null and date_trunc('month', completed_at at time zone ${tz}) = date_trunc('month', ${today}::date)) as projects,
        (select count(*)::int from activity_days where user_id = ${userId} and (tasks_completed > 0 or focus_seconds > 0) and date_trunc('month', day) = date_trunc('month', ${today}::date)) as active_days`,
  ]);

  // Series bucketed by day (≤31 days), week (≤120 days) or month.
  const bucket = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const keyOf = (d: string) => (bucket === "day" ? d : bucket === "week" ? weekStart(d) : d.slice(0, 7));
  const labelOf = (k: string) => {
    if (bucket === "month") return new Date(`${k}-15T12:00:00Z`).toLocaleDateString(locale, { month: "short", timeZone: "UTC" });
    return new Date(`${k}T12:00:00Z`).toLocaleDateString(locale, days <= 7 ? { weekday: "short", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" });
  };
  const keys: string[] = [];
  for (let i = 0; i < days; i++) { const k = keyOf(addDays(from, i)); if (keys[keys.length - 1] !== k) keys.push(k); }
  const tasksSeries = new Map(keys.map((k) => [k, 0]));
  for (const r of perDay) tasksSeries.set(keyOf(r.day), (tasksSeries.get(keyOf(r.day)) ?? 0) + r.n);
  const xpSeries = new Map(keys.map((k) => [k, 0]));
  for (const r of xpDays) if (r.day >= from && r.day <= today) xpSeries.set(keyOf(r.day), (xpSeries.get(keyOf(r.day)) ?? 0) + r.xp);
  const xpPerBucket = keys.map((k) => ({ label: labelOf(k), value: xpSeries.get(k) ?? 0, title: k }));
  const act = new Map(activity.map((r) => [r.day, r]));
  // Calendar heatmap: padded to start on a Monday so columns are whole weeks.
  const padStart = (new Date(`${from}T12:00:00Z`).getUTCDay() + 6) % 7;
  const heat: { day: string; value: number }[] = [];
  for (let i = -padStart; i < days; i++) {
    const d = addDays(from, i);
    const r = act.get(d);
    heat.push({ day: d, value: i < 0 ? 0 : (r?.tasks ?? 0) + Math.floor((r?.focus_min ?? 0) / 25) });
  }
  let cum = 0;
  const xpCumulative = keys.map((k) => ({ label: labelOf(k), value: (cum += xpSeries.get(k) ?? 0) }));

  const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const wd = weekdayNames.map((n, i) => ({ label: n, value: weekdays.find((w) => w.dow === i + 1)?.n ?? 0 }));
  const bestDay = [...wd].sort((a, b) => b.value - a.value)[0];

  return {
    from, bucket,
    summary: {
      ...summary,
      completionRate: summary.due_total ? Math.round((summary.due_done / summary.due_total) * 100) : null,
      onTimeRate: summary.with_due ? Math.round((summary.on_time / summary.with_due) * 100) : null,
      avgHours: summary.avg_hours === null ? null : Math.round(Number(summary.avg_hours) * 10) / 10,
      focusHours: Math.round((focus.sec / 3600) * 10) / 10,
      focusMinutes: Math.round(focus.sec / 60),
      focusSessions: focus.sessions,
      avgSessionMin: focus.sessions ? Math.round(focus.sec / focus.sessions / 60) : null,
    },
    tasksSeries: keys.map((k) => ({ label: labelOf(k), value: tasksSeries.get(k) ?? 0, title: k })),
    xpCumulative,
    xpPerBucket,
    heatmap: heat,
    projects,
    monthReport: { ...month, tasks: months.this_month, tasks_last: months.last_month },
    weekdays: wd,
    bestDay: bestDay?.value ? bestDay.label : null,
    peakHour: hours?.hour ?? null,
    challenges,
    breakdown: { byPriority, byDifficulty, byProject },
    weekly: weeks,
    monthly: months,
  };
}
