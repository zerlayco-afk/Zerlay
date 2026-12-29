import type { Metadata } from "next";
import Link from "next/link";
import { Flame, Sparkles, Timer, Trophy, CalendarClock, ArrowRight, Zap, Crown, CheckCircle2, ChevronDown } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getShell } from "@/lib/server/queries";
import { listTasks, weekCompletion } from "@/lib/server/tasks";
import { myStandings } from "@/lib/server/social";
import { addDays } from "@/lib/server/time";
import { updateChallenges } from "@/lib/server/engine";
import { Card, CardHeader, ProgressBar, Ring, Alert } from "@/components/app/ui";
import { BarChart, Heatmap } from "@/components/app/charts";
import { Icon } from "@/components/app/Icon";
import { TierBadge } from "@/components/app/UserAvatar";
import { TodayWidget, CustomizeDashboard, OneThing } from "@/components/app/dashboard/DashboardClient";
import { CHALLENGES, HOURS } from "@/lib/onboarding";
import { Target } from "lucide-react";
import { RoleHome } from "@/components/app/dashboard/RoleHome";
import { AskCoach } from "@/components/app/dashboard/AskCoach";
import { TodayProgress } from "@/components/app/dashboard/TodayProgress";

/** Minutes of focus a day the home ring counts towards (a calm default, shown as the goal on the card). */
const FOCUS_GOAL = 60;
import { getLocale, getTranslations } from "next-intl/server";
import { catalogText } from "@/lib/i18n/catalog";
import { intlLocale, levelKey } from "@/lib/i18n/locale";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dash"))("title") };
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ welcome?: string; devVerify?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [t, tl, locale] = await Promise.all([getTranslations("dash"), getTranslations(), getLocale()]);
  const loc = intlLocale(locale);
  const lvl = (level: number, name: string) => { const k = levelKey(level, name); return k ? tl(k) : name; };
  const shell = await getShell(user);
  const today = shell.today;
  await updateChallenges(sql, user.id, today).catch(() => {});

  const [standings, todayTasks, upcoming, noDate, week, challenges, achievements, [counts], heat, [nextDue], [focusToday]] = await Promise.all([
    myStandings(user.id),
    listTasks(user.id, today, { view: "today" }),
    listTasks(user.id, today, { view: "upcoming", limit: 5 }),
    listTasks(user.id, today, { view: "nodate", limit: 1 }),
    weekCompletion(user.id, today),
    sql<{ id: string; name: string; progress: number; target: number; status: string; window_end: string }[]>`
      select cp.id::text as id, c.name, cp.progress, c.target, cp.status, cp.window_end::text as window_end
      from challenge_participants cp join challenges c on c.id = cp.challenge_id
      where cp.user_id = ${user.id} and cp.status in ('active','completed') order by cp.joined_at desc limit 3`,
    sql<{ id: string; name: string; icon: string; unlocked_at: string }[]>`
      select a.id, a.name, a.icon, ua.unlocked_at::text as unlocked_at from user_achievements ua join achievements a on a.id = ua.achievement_id
      where ua.user_id = ${user.id} order by ua.unlocked_at desc limit 3`,
    sql<{ done: number; week_done: number }[]>`
      select count(*) filter (where completed_day = ${today})::int as done,
             count(*) filter (where completed_day >= ${addDays(today, -6)})::int as week_done
      from tasks where user_id = ${user.id} and parent_id is null and status = 'completed'`,
    sql<{ day: string; n: number }[]>`
      select completed_day::text as day, count(*)::int as n from tasks where user_id = ${user.id} and parent_id is null and status = 'completed' and completed_day >= ${addDays(today, -83)} group by completed_day`,
    sql<{ title: string; due_date: string }[]>`
      select title, due_date::text as due_date from tasks where user_id = ${user.id} and parent_id is null and status = 'pending' and due_date >= ${today} order by due_date limit 1`,
    sql<{ sec: number }[]>`
      select coalesce(sum(actual_sec), 0)::int as sec from focus_sessions
      where user_id = ${user.id} and kind = 'focus' and status = 'completed' and local_day = ${today}`,
  ]);
  // With nothing joined yet, suggest real challenges the user can start (free, individual, not already taken).
  const suggested = challenges.length >= 3 ? [] : await sql<{ id: string; name: string; duration_days: number; xp_reward: number }[]>`
    select c.id::text as id, c.name, c.duration_days, c.xp_reward from challenges c
    where c.active and c.scope = 'individual' and c.tier_required = 'free' and (c.ends_at is null or c.ends_at >= ${today})
      and not exists (select 1 from challenge_participants cp where cp.challenge_id = c.id and cp.user_id = ${user.id} and cp.status = 'active')
    order by case c.difficulty when 'easy' then 0 when 'medium' then 1 else 2 end, c.xp_reward desc limit 2`;

  const hidden = new Set(user.dashboard_widgets ?? []);
  const onboarding = user.onboarding ?? {};
  const fw = HOURS.find((h) => h.id === onboarding.preferredHours);
  const focusWindow = fw ? `${tl(`onb.hours.${fw.id}`)} (${fw.range})` : null;
  const tipId = CHALLENGES.find((c) => c.id === onboarding.challenges?.[0])?.id;
  const tip = tipId ? tl(`onb.tip.${tipId}`) : null;
  const owned = shell.owned;
  const show = (id: string) => !hidden.has(id) && (id !== "heatmap" || owned.has("widget-heatmap")) && (id !== "countdown" || owned.has("widget-countdown"));

  const pendingToday = todayTasks.filter((t) => t.status === "pending").length;
  // Next to focus on: today first, then the nearest deadline, then any open task without a date.
  const nextTask = todayTasks.find((t) => t.status === "pending") ?? upcoming[0] ?? noDate[0] ?? null;
  const totalToday = pendingToday + counts.done;
  const pct = totalToday ? Math.round((counts.done / totalToday) * 100) : 0;
  const focusMin = Math.round((focusToday?.sec ?? 0) / 60);
  const streakGoal = shell.streak < 7 ? 7 : shell.streak < 30 ? 30 : shell.streak < 100 ? 100 : 365;
  const hour = new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: user.timezone });
  const h = Number(hour);
  const firstName = user.display_name.split(" ")[0];
  const greeting = t(h < 12 ? "morning" : h < 18 ? "afternoon" : "evening", { name: firstName });
  const dateLabel = new Date().toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", timeZone: user.timezone });
  const daysToDue = nextDue ? Math.round((new Date(`${nextDue.due_date}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86400000) : 0;
  const heatDays = (() => {
    const map = new Map(heat.map((r) => [r.day, r.n]));
    return Array.from({ length: 84 }, (_, i) => { const d = addDays(today, i - 83); return { day: d, value: map.get(d) ?? 0 }; });
  })();
  const widgets = [
    ...["goals", "today", "progress", "streak", "coach", "focus", "upcoming", "week", "challenges", "achievements", "plan"],
    ...(owned.has("widget-heatmap") ? ["heatmap"] : []), ...(owned.has("widget-countdown") ? ["countdown"] : []),
  ].map((id) => ({ id, label: t(`w.${id}`) }));

  return (
    <>
      {sp.welcome ? (
        <div className="mb-5 space-y-2">
          <Alert tone="success">{t.rich("welcome", { name: firstName, b: (c) => <strong className="text-fg">{c}</strong> })}</Alert>
          {sp.devVerify ? <Alert tone="warning">{t("devVerify")} <a href={sp.devVerify} className="break-all underline">{t("devVerifyLink")}</a></Alert> : null}
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{dateLabel}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight sm:text-[28px]">{greeting}</h1>
          {show("goals") && onboarding.goals?.length ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted" data-testid="goals-line">
              <Target className="size-3.5 text-violet-3" aria-hidden="true" /><span>{t("goals")}:</span>
              {onboarding.goals.map((g, i) => (
                <span key={g} className="text-fg-2">
                  <Link href={`/app/coach?q=${encodeURIComponent(t("goalPrompt", { goal: g }))}`} title={t("planGoal")} className="underline decoration-line-strong underline-offset-2 hover:text-fg hover:decoration-violet-3">{g}</Link>{i < onboarding.goals!.length - 1 ? " ·" : ""}
                </span>
              ))}
              <Link href="/onboarding?edit=1" className="-my-3 inline-flex min-h-11 items-center px-1.5 text-violet-3 hover:underline">{t("edit")}</Link>
            </p>
          ) : null}
        </div>
        <CustomizeDashboard widgets={widgets} hidden={[...hidden]} />
      </div>

      <RoleHome type={user.account_type} userId={user.id} today={today} />

      {/* 1 · Ask the AI coach: the first thing on home. */}
      <AskCoach guest={user.is_guest} />

      {/* 2 · Today's tasks and one button to start focusing. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {show("today") ? (
          <Card className="flex flex-col p-5 lg:col-span-7" aria-labelledby="w-today">
            <div className="mb-4 flex items-center gap-4">
              <Ring value={pct / 100} size={64} stroke={7}>
                <span className="text-[13px] font-semibold tabular-nums">{pct}%</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <h2 id="w-today" className="text-[16px] font-semibold">{t("w.today")}</h2>
                <p className="text-[13px] text-muted">{pendingToday ? t("left", { n: pendingToday }) : totalToday ? t("allDone") : t("nothingPlanned")} <span className="whitespace-nowrap">{t("goal", { goal: user.daily_goal })}</span></p>
              </div>
              <Link href="/app/tasks?view=today" className="-my-3 inline-flex min-h-11 shrink-0 items-center px-1 text-[12.5px] text-violet-3 hover:underline">{t("allTasks")}</Link>
            </div>
            <TodayWidget tasks={todayTasks.slice(0, 3)} today={today} doneToday={counts.done} leftToday={pendingToday} />
          </Card>
        ) : null}

        <div className="flex flex-col gap-4 lg:col-span-5">
      {show("focus") ? (
            <section aria-labelledby="w-focus" data-testid="focus-hero" className="relative overflow-hidden rounded-2xl border border-violet/25 bg-gradient-to-br from-violet/[0.14] via-ink-900 to-ink-900 p-5 sm:p-6">
              <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-violet/25 blur-3xl" />
              <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4">
                <div className="min-w-0 flex-1 basis-[260px]">
                  <h2 id="w-focus" className="text-[13px] font-medium uppercase tracking-[0.14em] text-violet-3">{t("nextUp")}</h2>
                  <p className="mt-1.5 truncate text-[20px] font-semibold tracking-tight sm:text-[22px]">{nextTask ? nextTask.title : t("noNext")}</p>
                  <p className="mt-1 text-[13px] text-muted">{nextTask ? t("focusText") : t("noNextSub")}</p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <Link href={nextTask ? `/app/focus?task=${nextTask.id}` : "/app/focus"} data-testid="start-focus"
                    className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-6 text-[15px] font-semibold text-on-accent shadow-[0_10px_30px_-12px_var(--color-violet)] transition hover:brightness-110 sm:flex-none">
                    <Timer className="size-[18px]" aria-hidden="true" />{t("startFocus")}
                  </Link>
                </div>
              </div>
            </section>
          ) : null}

          <TodayProgress items={[
            { id: "tasks", href: "/app/tasks?view=today", icon: "tasks", label: t("prog.tasks"), value: `${counts.done}/${user.daily_goal}`, sub: t("prog.tasksSub"), ratio: user.daily_goal ? counts.done / user.daily_goal : 0 },
            { id: "focus", href: "/app/focus", icon: "focus", label: t("prog.focus"), value: t("prog.min", { n: focusMin }), sub: t("prog.focusSub", { n: FOCUS_GOAL }), ratio: focusMin / FOCUS_GOAL },
            { id: "streak", href: "/app/xp", icon: "streak", label: t("prog.streak"), value: t("prog.days", { n: shell.streak }), sub: t("prog.streakSub", { n: streakGoal }), ratio: shell.streak / streakGoal },
            { id: "level", href: "/app/xp", icon: "level", label: t("prog.level", { n: shell.level.level }), value: `${Math.round(shell.level.progress * 100)}%`, sub: lvl(shell.level.level, shell.level.name), ratio: shell.level.progress },
          ]} title={t("prog.title")} xp={user.xp_balance.toLocaleString(loc)} xpLabel={t("prog.xp")} />
        </div>
      </div>

      {/* 3 · Everything else, folded away so home stays simple. */}
      <details className="group mt-6" data-testid="home-more">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-line px-4 py-2.5 text-[14px] font-medium text-fg-2 transition hover:border-line-strong hover:text-fg [&::-webkit-details-marker]:hidden">
          {t("moreHome")}<ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-12">
          {show("coach") ? (
            <Card className="relative overflow-hidden p-5" aria-labelledby="w-coach">
              <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-violet/20 blur-3xl" />
              <CardHeader id="w-coach" title={<span className="inline-flex items-center gap-2"><Sparkles className="size-4 text-violet-3" />{t("coach")}</span>} />
              {tip ? <p className="mb-3 text-[13px] text-fg-2" data-testid="coach-tip"><span className="text-muted">{t("tip")}</span> {tip}</p> : null}
              <OneThing />
            </Card>
          ) : null}
          {show("countdown") && nextDue ? (
            <Card className="p-5" aria-labelledby="w-count">
              <CardHeader id="w-count" title={t("nextDeadline")} />
              <p className="truncate text-[15px] font-medium">{nextDue.title}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums text-z-orange">{daysToDue}<span className="ml-1 text-sm font-normal text-muted">{t("daysLeft", { n: daysToDue })}</span></p>
            </Card>
          ) : null}
          {show("upcoming") ? (
            <Card className="flex min-h-0 flex-col p-5 lg:flex-1" aria-labelledby="w-up">
              <CardHeader id="w-up" title={<span className="inline-flex items-center gap-2"><CalendarClock className="size-4 text-violet-3" />{t("upcoming")}</span>} action={<Link href="/app/tasks?view=upcoming" className="text-[12.5px] text-violet-3 hover:underline">{t("viewAll")}</Link>} />
              {upcoming.length ? (
                <ul className="space-y-2">
                  {upcoming.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-[13.5px]">
                      <span className="truncate">{t.title}</span>
                      <span className="shrink-0 text-[12px] text-muted">{new Date(`${t.due_date}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" })}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">{t("noUpcoming")}</p>}
              {upcoming.length < 5 ? (
                <div className="mt-auto pt-4">
                  <Link href={`/app/coach?q=${encodeURIComponent(t("planWeekPrompt"))}`} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted transition hover:border-violet/40 hover:text-fg">
                    <span>{t("planWeek")}</span><ArrowRight className="size-3.5 shrink-0" />
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>

      {/* 3 · How much progress have I made? Everything else, quieter and lower down. */}
      <h2 className="mb-3 mt-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-subtle" id="your-progress">{t("yourProgress")}</h2>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-labelledby="your-progress" role="region">
        {show("progress") ? (
          <Card className="flex flex-col justify-center p-5 lg:col-span-7" aria-labelledby="w-progress">
            <h3 id="w-progress" className="text-[15px] font-semibold">{t("level", { level: shell.level.level, name: lvl(shell.level.level, shell.level.name) })}</h3>
            <div className="mt-2 flex items-center justify-between text-[13px]">
              <span className="text-muted">{t("doneToday", { done: counts.done, total: totalToday })}</span>
              <span className="text-muted tabular-nums">{user.xp_lifetime.toLocaleString(loc)}{shell.level.next ? ` / ${shell.level.next.toLocaleString(loc)}` : ""} XP</span>
            </div>
            <ProgressBar value={shell.level.progress * 100} className="mt-2" label={t("levelProgress")} />
            <p className="mt-2 flex flex-wrap gap-x-2.5 text-[12px] text-subtle"><span>{shell.level.next ? t("toNext", { xp: (shell.level.next - user.xp_lifetime).toLocaleString(loc), name: lvl(shell.level.level + 1, shell.level.nextName ?? "") }) : t("topLevel")}</span>
              {standings[0] ? <Link href="/app/leaderboard" className="whitespace-nowrap text-muted hover:text-fg hover:underline">{t("rank", { rank: standings[0].rank.toLocaleString(loc), total: standings[0].total.toLocaleString(loc) })}</Link> : null}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-line p-2.5"><p className="flex items-center gap-1 text-[12px] text-muted"><Zap className="size-3" />{t("balance")}</p><p className="mt-1 text-lg font-semibold tabular-nums">{user.xp_balance.toLocaleString(loc)}</p></div>
              <div className="rounded-xl border border-line p-2.5"><p className="flex items-center gap-1 whitespace-nowrap text-[12px] text-muted"><CheckCircle2 className="size-3" />{t("thisWeek")}</p><p className="mt-1 text-lg font-semibold tabular-nums">{counts.week_done} <span className="text-[12px] font-normal text-muted">{t("tasks", { n: counts.week_done })}</span></p></div>
            </div>
          </Card>
        ) : null}

        {show("streak") ? (
          <Card className="flex flex-col justify-between p-5 lg:col-span-5" aria-labelledby="w-streak">
            <CardHeader id="w-streak" title={t("streak")} subtitle={t("best", { n: user.best_streak })} />
            <div className="flex items-end gap-3">
              <Flame className={`size-10 ${shell.streak ? "text-z-orange" : "text-subtle"}`} aria-hidden="true" />
              <p className="text-4xl font-semibold tabular-nums">{shell.streak}<span className="ml-1 text-base font-normal text-muted">{t("days", { n: shell.streak })}</span></p>
            </div>
            <p className="mt-3 text-[12.5px] text-muted">{shell.streak ? t("streakKeep") : t("streakStart")} {t("streakBonus")}</p>
            {focusWindow || (onboarding.dayStart && onboarding.dayEnd) ? (
              <p className="mt-3 border-t border-line pt-3 text-[12.5px] text-muted">
                {focusWindow ? <span className="mr-3">{t("focusWindow")} <strong className="whitespace-nowrap font-medium text-fg-2">{focusWindow}</strong></span> : null}
                {onboarding.dayStart && onboarding.dayEnd ? <span className="whitespace-nowrap">{t("workingHours")} {onboarding.dayStart}–{onboarding.dayEnd}</span> : null}
              </p>
            ) : null}
          </Card>
        ) : null}

        {show("week") ? (
          <Card className="flex flex-col p-5 lg:col-span-7" aria-labelledby="w-week">
            <CardHeader id="w-week" title={t("week")} subtitle={t("weekSub")} action={<Link href="/app/analytics" className="text-[12.5px] text-violet-3 hover:underline">{t("analytics")}</Link>} />
            {week.some((d) => d.n > 0) ? (
              <BarChart label={t("weekChart")} highlight={6}
                data={week.map((d) => ({ label: new Date(`${d.day}T12:00:00Z`).toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" }), value: d.n, title: d.day }))} />
            ) : <p className="grid min-h-[120px] place-items-center rounded-xl border border-dashed border-line px-4 text-center text-[13px] text-muted">{t("weekEmpty")}</p>}
            {(() => {
              const total = week.reduce((a, d) => a + d.n, 0);
              const best = week.reduce((b, d) => (d.n > b.n ? d : b), week[0] ?? { day: today, n: 0 });
              const active = week.filter((d) => d.n > 0).length;
              return (
                <div className="mt-auto pt-4"><p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
                  <span className="font-medium tabular-nums text-fg">{t("inDays", { n: total })}</span>
                  <span>{t("daysActive", { n: active })}</span>
                  {best && best.n > 0 ? <span className="whitespace-nowrap">{t("bestDay")} <span className="font-medium text-fg">{new Date(`${best.day}T12:00:00Z`).toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" })}</span></span> : null}
                </p></div>
              );
            })()}
          </Card>
        ) : null}


        {show("challenges") ? (
          <Card className="flex flex-col p-5 lg:col-span-5" aria-labelledby="w-ch">
            <CardHeader id="w-ch" title={<span className="inline-flex items-center gap-2"><Trophy className="size-4 text-z-orange" />{t(challenges.length ? "challenges" : "challengesTry")}</span>} action={<Link href="/app/challenges" className="text-[12.5px] text-violet-3 hover:underline">{t("browse")}</Link>} />
            {challenges.length ? (
              <ul className="space-y-3">
                {challenges.map((c) => (
                  <li key={c.id}>
                    <div className="flex justify-between text-[13.5px]"><span className="truncate">{catalogText(c.name, locale)}</span><span className="text-muted tabular-nums">{c.status === "completed" ? t("claim") : `${Math.min(c.progress, c.target)}/${c.target}`}</span></div>
                    <ProgressBar value={(Math.min(c.progress, c.target) / c.target) * 100} className="mt-1.5" tone={c.status === "completed" ? "green" : "violet"} label={catalogText(c.name, locale)} />
                  </li>
                ))}
              </ul>
            ) : null}
            {challenges.length && suggested.length ? (
              <div className="mt-5 border-t border-line pt-4">
                <p className="text-[12px] text-muted">{t("tryNext")}</p>
                <Link href="/app/challenges" className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[13px] transition hover:border-violet/40">
                  <span className="min-w-0"><span className="block truncate font-medium text-fg">{catalogText(suggested[0].name, locale)}</span><span className="text-[12px] text-muted">{t("challengeDays", { n: suggested[0].duration_days })}</span></span>
                  <span className="shrink-0 rounded-full bg-z-orange/12 px-2 py-0.5 text-[12px] font-medium tabular-nums text-z-orange">+{suggested[0].xp_reward} XP</span>
                </Link>
              </div>
            ) : null}
            {challenges.length ? null : (
              <div>
                <p className="text-[13px] text-muted">{t("joinHint")}</p>
                {suggested.length ? (
                  <ul className="mt-3 space-y-2">
                    {suggested.map((c) => (
                      <li key={c.id}>
                        <Link href="/app/challenges" className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[13px] transition hover:border-violet/40">
                          <span className="min-w-0"><span className="block truncate font-medium text-fg">{catalogText(c.name, locale)}</span><span className="text-[12px] text-muted">{t("challengeDays", { n: c.duration_days })}</span></span>
                          <span className="shrink-0 rounded-full bg-z-orange/12 px-2 py-0.5 text-[12px] font-medium tabular-nums text-z-orange">+{c.xp_reward} XP</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
            {challenges.length < 3 ? (
              <div className="mt-auto pt-4">
                <Link href="/app/challenges" className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-[13px] text-muted transition hover:border-violet/40 hover:text-fg">
                  <span>{t("findChallenge")}</span><ArrowRight className="size-3.5 shrink-0" />
                </Link>
              </div>
            ) : null}
          </Card>
        ) : null}

        {show("achievements") ? (
          <Card className="p-5 lg:col-span-12" aria-labelledby="w-ach">
            <CardHeader id="w-ach" title={t("achievements")} action={<Link href="/app/profile#achievements" className="text-[12.5px] text-violet-3 hover:underline">{t("gallery")}</Link>} />
            {achievements.length ? (
              <ul className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
                {achievements.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                    <span className="grid size-8 place-items-center rounded-lg bg-yellow-400/15 text-yellow-500"><Icon name={a.icon} className="size-4" /></span>
                    <span className="flex-1 text-[13.5px]">{catalogText(a.name, locale)}</span>
                    <span className="text-[12px] tabular-nums text-muted">{new Date(a.unlocked_at).toLocaleDateString(loc, { day: "numeric", month: "short" })}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[13px] text-muted">{t("firstAch")}</p>}
          </Card>
        ) : null}

        {show("heatmap") ? (
          <Card className="p-5 lg:col-span-8" aria-labelledby="w-heat">
            <CardHeader id="w-heat" title={t("heatmap")} />
            <Heatmap days={heatDays} label={t("heatmapLabel")} />
          </Card>
        ) : null}

        {show("plan") ? (
          <Card className={`flex items-center gap-4 p-5 ${show("heatmap") ? "lg:col-span-4" : "lg:col-span-12"}`} aria-labelledby="w-plan">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-yellow-400/12 text-yellow-500"><Crown className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <h2 id="w-plan" className="flex items-center gap-2 text-[15px] font-semibold">{t("plan", { name: shell.plan.name })} <TierBadge tier={shell.tier} /></h2>
              <p className="text-[12.5px] text-muted">{t("aiDaily", { n: shell.plan.aiDaily })}</p>
            </div>
            <Link href={shell.tier === "free" ? "/pricing" : "/app/billing"} className="text-[13px] font-medium text-violet-3 hover:underline">{shell.tier === "free" ? t("upgrade") : t("manage")}</Link>
          </Card>
        ) : null}
      </div>
        </div>
      </details>
    </>
  );
}
