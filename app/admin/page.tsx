import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Users, Trophy, Store, Medal, Wallet, Bot, Settings2, Flag, LayoutDashboard, ScrollText, ArrowLeft, School } from "lucide-react";
import { requireAdmin } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getConfig, TIERS } from "@/lib/server/config";
import { effectiveTier, type SubscriptionRow } from "@/lib/server/entitlements";
import { aiConfigured, aiProvider } from "@/lib/server/ai";
import { stripeConfigured, stripeTestMode } from "@/lib/server/stripe";
import { emailConfigured } from "@/lib/server/email";
import { paymentMode, PREPAID_PROVIDERS } from "@/lib/server/payments";
import { Card, CardHeader, Pill } from "@/components/app/ui";
import { AchievementEditor, ChallengeEditor, RefundButton, ConfigEditor, ItemEditor, ReportActions, SchoolAccess, UserAdmin } from "@/components/admin/AdminForms";
import { ScrollRow } from "@/components/app/ScrollRow";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const TABS = [
  ["overview", "Overview", LayoutDashboard], ["users", "Users", Users], ["challenges", "Challenges", Trophy], ["achievements", "Achievements", Medal], ["rewards", "Rewards", Store], ["payments", "Payments", Wallet], ["schools", "Schools", School], ["ai", "AI usage", Bot],
  ["config", "XP, levels & plans", Settings2], ["reports", "Reports", Flag], ["audit", "Audit log", ScrollText],
] as const;

/** "goal_days ≥ 7" → "Goal days ≥ 7" (internal metric keys read as words). */
const humanize = (m: string) => { const t = m.replace(/^([a-z]+(?:_[a-z]+)+)/, (k) => k.replace(/_/g, " ")); return t[0].toUpperCase() + t.slice(1); };

/** One catalog row: name and facts on the left, status and edit on the right (the same place on every row). */
function AdminRow({ title, meta, active, action }: { title: string; meta: string[]; active: boolean; action: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 text-[13.5px]">
      <p className="min-w-0 font-semibold">{title}</p>
      <div className="flex items-center gap-2 sm:row-span-2">{active ? <Pill tone="green">Active</Pill> : <Pill tone="neutral">Hidden</Pill>}{action}</div>
      <div className="col-span-2 overflow-hidden sm:col-span-1">
        <p className="-ml-3.5 flex flex-wrap text-[12.5px] text-muted">{meta.map((m, i) => <span key={i} className="relative whitespace-nowrap pl-3.5 before:absolute before:left-[5px] before:content-['·']">{humanize(m)}</span>)}</p>
      </div>
    </li>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.some(([t]) => t === sp.tab) ? sp.tab! : "overview";
  const cfg = await getConfig();

  let body: React.ReactNode = null;
  if (tab === "overview") {
    const [[s], subs] = await Promise.all([
      sql<{ users: number; new7: number; active_today: number; active7: number; tasks7: number; xp7: number; ai_today: number; focus7: number; open_reports: number }[]>`
        select (select count(*)::int from users where not is_demo and not is_guest) as users, /* demo accounts are excluded from every number here; they only use the built-in planner, so they add no AI cost */
          (select count(*)::int from users where not is_demo and not is_guest and created_at > now() - interval '7 days') as new7,
          (select count(distinct user_id)::int from activity_days where user_id not in (select id from users where is_demo or is_guest) and day = current_date) as active_today,
          (select count(distinct user_id)::int from activity_days where user_id not in (select id from users where is_demo or is_guest) and day > current_date - 7) as active7,
          (select count(*)::int from tasks where user_id not in (select id from users where is_demo or is_guest) and status = 'completed' and completed_at > now() - interval '7 days') as tasks7,
          (select coalesce(sum(amount),0)::int from xp_transactions where user_id not in (select id from users where is_demo or is_guest) and amount > 0 and created_at > now() - interval '7 days') as xp7,
          (select coalesce(sum(count),0)::int from ai_usage where user_id not in (select id from users where is_demo or is_guest) and day = current_date) as ai_today,
          (select coalesce(sum(actual_sec),0)::int / 3600 from focus_sessions where user_id not in (select id from users where is_demo or is_guest) and status = 'completed' and started_at > now() - interval '7 days') as focus7,
          (select count(*)::int from reports where status = 'open') as open_reports`,
      sql<SubscriptionRow[]>`select tier, status, billing_interval, provider, current_period_end, cancel_at_period_end from subscriptions`,
    ]);
    const [[eng], features, revenue, [ai30], cron] = await Promise.all([
      sql<{ dau: number; wau: number; mau: number; d1_base: number; d1: number; w1_base: number; w1: number }[]>`
        select
          (select count(distinct user_id)::int from activity_days where user_id not in (select id from users where is_demo or is_guest) and day = current_date and (tasks_completed > 0 or focus_seconds > 0)) as dau,
          (select count(distinct user_id)::int from activity_days where user_id not in (select id from users where is_demo or is_guest) and day > current_date - 7 and (tasks_completed > 0 or focus_seconds > 0)) as wau,
          (select count(distinct user_id)::int from activity_days where user_id not in (select id from users where is_demo or is_guest) and day > current_date - 30 and (tasks_completed > 0 or focus_seconds > 0)) as mau,
          (select count(*)::int from users where not is_demo and not is_guest and created_at::date between current_date - 31 and current_date - 2) as d1_base,
          (select count(*)::int from users u where not u.is_demo and not u.is_guest and u.created_at::date between current_date - 31 and current_date - 2
             and exists (select 1 from activity_days a where a.user_id = u.id and a.day = u.created_at::date + 1 and (a.tasks_completed > 0 or a.focus_seconds > 0))) as d1,
          (select count(*)::int from users where not is_demo and not is_guest and created_at::date between current_date - 42 and current_date - 14) as w1_base,
          (select count(*)::int from users u where not u.is_demo and not u.is_guest and u.created_at::date between current_date - 42 and current_date - 14
             and exists (select 1 from activity_days a where a.user_id = u.id and a.day between u.created_at::date + 7 and u.created_at::date + 13 and (a.tasks_completed > 0 or a.focus_seconds > 0))) as w1`,
      sql<{ feature: string; users: number }[]>`
        select 'Completed a task' as feature, count(distinct user_id)::int as users from tasks where user_id not in (select id from users where is_demo or is_guest) and status = 'completed' and completed_at > now() - interval '30 days'
        union all select 'Focus session', count(distinct user_id)::int from focus_sessions where user_id not in (select id from users where is_demo or is_guest) and status = 'completed' and kind = 'focus' and started_at > now() - interval '30 days'
        union all select 'AI coach / planner', count(distinct user_id)::int from ai_requests where user_id not in (select id from users where is_demo or is_guest) and created_at > now() - interval '30 days'
        union all select 'Projects', count(distinct user_id)::int from projects where user_id not in (select id from users where is_demo or is_guest) and created_at > now() - interval '30 days'
        union all select 'Challenges', count(distinct user_id)::int from challenge_participants where user_id not in (select id from users where is_demo or is_guest) and joined_at > now() - interval '30 days'
        union all select 'Store purchase', count(distinct user_id)::int from purchases where user_id not in (select id from users where is_demo or is_guest) and created_at > now() - interval '30 days'
        union all select 'Friends', count(distinct requester_id)::int from friendships where created_at > now() - interval '30 days'`,
      sql<{ provider: string; currency: string; net: number }[]>`
        select provider, upper(currency) as currency,
          (coalesce(sum(amount_cents) filter (where kind = 'charge' and status = 'paid'), 0) - coalesce(sum(amount_cents) filter (where kind = 'refund'), 0))::int as net
        from payments where created_at > now() - interval '30 days' group by 1, 2 order by 1`,
      sql<{ n: number; cost: number; errors: number }[]>`
        select count(*)::int as n, coalesce(sum(cost_usd), 0)::float as cost, count(*) filter (where status = 'error')::int as errors from ai_requests where created_at > now() - interval '30 days' and (user_id is null or user_id not in (select id from users where is_demo or is_guest))`,
      sql<{ started_at: string; ok: boolean | null }[]>`select started_at::text as started_at, ok from cron_runs order by id desc limit 1`,
    ]);
    const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
    const counts: Record<string, number> = { free: 0, silver: 0, gold: 0, diamond: 0 };
    let mrr = 0;
    for (const r of subs) {
      const t = effectiveTier(r);
      counts[t]++;
      if (t !== "free" && r.provider === "stripe" && r.status !== "canceled" && !r.cancel_at_period_end) mrr += r.billing_interval === "year" ? cfg.plans[t].priceYearly / 12 : r.billing_interval === "half_year" ? cfg.plans[t].priceHalfYear / 6 : cfg.plans[t].priceMonthly;
    }
    counts.free += Math.max(0, s.users - subs.length);
    body = (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Users", s.users], ["New (7 days)", s.new7], ["Active today", s.active_today], ["Active (7 days)", s.active7], ["Tasks done (7 days)", s.tasks7], ["XP earned (7 days)", s.xp7], ["Focus hours (7 days)", s.focus7], ["AI requests today", s.ai_today]].map(([l, v]) => (
            <Card key={l as string} className="p-4"><p className="text-[12px] text-muted">{l}</p><p className="mt-1 text-xl font-semibold tabular-nums">{(v as number).toLocaleString()}</p></Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5"><CardHeader title="Engagement" subtitle="Active = did a task or focus session." />
            <ul className="space-y-1.5 text-[14px]">
              <li className="flex justify-between">Daily active (DAU)<span className="tabular-nums">{eng.dau}</span></li>
              <li className="flex justify-between">Weekly active (WAU)<span className="tabular-nums">{eng.wau}</span></li>
              <li className="flex justify-between">Monthly active (MAU)<span className="tabular-nums">{eng.mau}</span></li>
              <li className="flex justify-between">DAU / MAU<span className="tabular-nums">{pct(eng.dau, eng.mau)}</span></li>
              <li className="flex justify-between" title={`${eng.d1} of ${eng.d1_base} users who signed up 2–31 days ago`}>Day-1 retention<span className="tabular-nums">{pct(eng.d1, eng.d1_base)}</span></li>
              <li className="flex justify-between" title={`${eng.w1} of ${eng.w1_base} users who signed up 2–6 weeks ago`}>Week-1 retention<span className="tabular-nums">{pct(eng.w1, eng.w1_base)}</span></li>
            </ul>
          </Card>
          <Card className="p-5"><CardHeader title="Feature usage" subtitle="Distinct users, last 30 days" />
            <ul className="space-y-1.5 text-[14px]">{features.map((f) => <li key={f.feature} className="flex justify-between">{f.feature}<span className="tabular-nums">{f.users}</span></li>)}</ul>
          </Card>
          <Card className="flex flex-col p-5"><CardHeader title="Revenue (30 days)" subtitle="Verified payments only, net of refunds." />
            {revenue.length === 0 ? <p className="text-[13.5px] text-muted">No verified payments yet.</p> : (
              <ul className="space-y-1.5 text-[14px]">{revenue.map((r) => <li key={r.provider + r.currency} className="flex justify-between"><span className="capitalize">{r.provider}{r.provider === "sandbox" ? " (test)" : ""}</span><span className="tabular-nums">{new Intl.NumberFormat("en", { style: "currency", currency: r.currency, currencyDisplay: "code" }).format(r.net / 100)}</span></li>)}</ul>
            )}
            <div className="mt-auto pt-4"><p className="border-t border-line pt-3 text-[12.5px] text-muted">AI cost (30 days): ${ai30.cost.toFixed(2)} across {ai30.n} requests{ai30.errors ? `, ${ai30.errors} errors` : ""}. <Link href="/admin?tab=ai" className="text-violet-3 hover:underline">Details</Link></p></div>
          </Card>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5"><CardHeader title="Subscriptions" subtitle={mrr > 0 ? `Estimated MRR from active Stripe subscriptions: $${mrr.toFixed(2)}` : "Users by plan (prepaid and admin grants included)."} />
            <ul className="space-y-1.5 text-[14px]">{TIERS.map((t) => <li key={t} className="flex justify-between capitalize"><span>{t}</span><span className="tabular-nums">{counts[t]}</span></li>)}</ul>
          </Card>
          <Card className="p-5"><CardHeader title="Integrations" subtitle="Service status on this server." />
            <ul className="space-y-2 text-[14px]">
              <li className="flex justify-between">AI coach ({aiProvider() === "gemini" ? "Google Gemini" : aiProvider() === "anthropic" ? "Anthropic" : "Anthropic or Gemini"}) {aiConfigured() ? <Pill tone="green">Connected</Pill> : <Pill tone="orange">Not configured</Pill>}</li>
              <li className="flex justify-between">Payments (Stripe) {stripeConfigured() ? <Pill tone="green">{stripeTestMode() ? "Test mode" : "Live"}</Pill> : <Pill tone="orange">Not configured</Pill>}</li>
              <li className="flex justify-between">Email (Resend) {emailConfigured() ? <Pill tone="green">Connected</Pill> : <Pill tone="orange">Not configured</Pill>}</li>
              <li className="flex justify-between">Checkout {(() => { const m = paymentMode(); return m.kind === "prepaid" ? <Pill tone={m.provider.testMode() ? "orange" : "green"}>{m.provider.label}</Pill> : m.kind === "stripe" ? <Pill tone="green">Stripe</Pill> : <Pill tone="orange">Not on sale</Pill>; })()}</li>
              <li className="flex justify-between">Daily jobs (cron) {cron[0] ? <Pill tone={cron[0].ok ? "green" : "pink"}>{cron[0].ok ? "OK" : "Errors"} · {fmtDateTime(cron[0].started_at)}</Pill> : <Pill tone="orange">Never run</Pill>}</li>
              <li className="flex justify-between">Open reports <span className="tabular-nums">{s.open_reports}</span></li>
            </ul>
          </Card>
        </div>
      </div>
    );
  } else if (tab === "users") {
    const q = (sp.q ?? "").trim().replace(/[%_]/g, "");
    const users = await sql<{ id: string; username: string; email: string; display_name: string; role: string; disabled: boolean; xp_balance: number; xp_lifetime: number; created_at: string }[]>`
      select id, username::text as username, email::text as email, display_name, role, disabled_at is not null as disabled, xp_balance, xp_lifetime, created_at::text as created_at
      from users ${q ? sql`where username ilike ${q + "%"} or email ilike ${"%" + q + "%"} or display_name ilike ${"%" + q + "%"}` : sql``}
      order by created_at desc limit 50`;
    const subs = await sql<(SubscriptionRow & { user_id: string })[]>`select user_id, tier, status, billing_interval, provider, current_period_end, cancel_at_period_end from subscriptions where user_id = any(${users.map((u) => u.id)})`;
    const tierOf = new Map(subs.map((s) => [s.user_id, effectiveTier(s)]));
    body = (
      <Card className="p-5">
        <form className="mb-4 flex gap-2" action="/admin"><input type="hidden" name="tab" value="users" /><input name="q" defaultValue={sp.q} placeholder="Search users" aria-label="Search users" className="h-10 flex-1 rounded-xl border border-line-strong bg-ink-850 px-3.5 text-[14px]" /><button className="h-10 shrink-0 rounded-xl border border-line-strong px-4 text-sm hover:bg-fg/[0.05]">Search</button></form>
        <div className="text-[13.5px]">
          <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.6fr)_80px_130px_110px_90px_96px] gap-4 border-b border-line py-2 text-left text-[12.5px] text-muted lg:grid">
            <span>User</span><span>Email</span><span>Plan</span><span>XP balance / lifetime</span><span>Joined</span><span>Status</span><span className="sr-only">Actions</span>
          </div>
          <ul className="divide-y divide-line">{users.map((u) => (
            <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.6fr)_80px_130px_110px_90px_96px]">
              <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">{u.display_name} <span className="text-muted">@{u.username}</span></span>{u.role === "admin" ? <Pill tone="violet">Admin</Pill> : null}</span>
              <span className="row-span-3 self-start justify-self-end lg:order-last lg:row-span-1 lg:self-center"><UserAdmin user={{ id: u.id, username: u.username, role: u.role, disabled: u.disabled, tier: tierOf.get(u.id) ?? "free" }} self={u.id === admin.id} /></span>
              <span className="truncate text-muted">{u.email}</span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted lg:contents lg:text-[13.5px]">
                <span className="capitalize text-fg-2">{tierOf.get(u.id) ?? "free"}</span>
                <span className="tabular-nums">{u.xp_balance} / {u.xp_lifetime} XP</span>
                <span className="hidden tabular-nums lg:block">{fmtDate(u.created_at)}</span>
                <span>{u.disabled ? <Pill tone="pink">Disabled</Pill> : <Pill tone="green">Active</Pill>}</span>
              </span>
            </li>
          ))}</ul>
        </div>
      </Card>
    );
  } else if (tab === "challenges") {
    const rows = await sql<{ id: string; slug: string; name: string; description: string; metric: string; metric_param: string | null; target: number; duration_days: number; difficulty: string; xp_reward: number; tier_required: string; active: boolean; scope: string; participants: number; completed: number }[]>`
      select c.*, (select count(*)::int from challenge_participants p where p.challenge_id = c.id) as participants,
        (select count(*)::int from challenge_participants p where p.challenge_id = c.id and p.status in ('completed','claimed')) as completed
      from challenges c order by c.created_at`;
    body = (
      <Card className="p-5"><CardHeader title="Challenges" subtitle="Time-boxed goals users can join." action={<ChallengeEditor />} />
        <ul className="divide-y divide-line">{rows.map((c) => (
          <AdminRow key={c.id} title={c.name} meta={[`${c.metric} ≥ ${c.target} in ${c.duration_days}d`, `${c.xp_reward} XP`, c.tier_required, ...(c.scope === "community" ? ["community"] : []), `${c.participants} joined, ${c.completed} done`]} active={c.active} action={<ChallengeEditor c={c} />} />
        ))}</ul>
      </Card>
    );
  } else if (tab === "achievements") {
    const rows = await sql<{ id: string; name: string; description: string; icon: string; criteria: { type: string; count: number }; xp_reward: number; tier_required: string; sort: number; active: boolean; unlocked: number }[]>`
      select a.*, (select count(*)::int from user_achievements ua where ua.achievement_id = a.id) as unlocked from achievements a order by a.sort, a.id`;
    body = (
      <Card className="p-5"><CardHeader title="Achievements" subtitle="Unlocks are checked on the server after each activity. XP from an achievement is granted once." action={<AchievementEditor />} />
        <ul className="divide-y divide-line">{rows.map((a) => (
          <AdminRow key={a.id} title={a.name} meta={[`${a.criteria.type} ≥ ${a.criteria.count}`, `${a.xp_reward} XP`, a.tier_required, `${a.unlocked} unlocked`]} active={a.active} action={<AchievementEditor a={a} />} />
        ))}</ul>
      </Card>
    );
  } else if (tab === "ai") {
    const [[tot], byKind, byDay, errors, top] = await Promise.all([
      sql<{ n: number; ai: number; planner: number; refused: number; errors: number; quota: number; tin: number; tout: number; cost: number; cost_today: number; avg_ms: number | null }[]>`
        select count(*)::int as n, count(*) filter (where source = 'ai')::int as ai, count(*) filter (where source = 'planner')::int as planner,
          count(*) filter (where status = 'refused')::int as refused, count(*) filter (where status = 'error')::int as errors, count(*) filter (where status = 'quota')::int as quota,
          coalesce(sum(input_tokens), 0)::int as tin, coalesce(sum(output_tokens), 0)::int as tout, coalesce(sum(cost_usd), 0)::float as cost,
          coalesce(sum(cost_usd) filter (where created_at::date = current_date), 0)::float as cost_today,
          avg(latency_ms) filter (where source = 'ai' and status = 'ok')::float as avg_ms
        from ai_requests where created_at > now() - interval '30 days' and (user_id is null or user_id not in (select id from users where is_demo or is_guest))`,
      sql<{ kind: string; n: number; cost: number; cached: number; errors: number }[]>`select kind, count(*)::int as n, coalesce(sum(cost_usd), 0)::float as cost, count(*) filter (where source = 'cache')::int as cached, count(*) filter (where status = 'error')::int as errors from ai_requests where created_at > now() - interval '30 days' group by 1 order by 2 desc`,
      sql<{ day: string; n: number; cost: number }[]>`select created_at::date::text as day, count(*)::int as n, coalesce(sum(cost_usd), 0)::float as cost from ai_requests where created_at > now() - interval '14 days' group by 1 order by 1`,
      sql<{ created_at: string; kind: string; error: string | null; model: string | null }[]>`select created_at::text as created_at, kind, error, model from ai_requests where status = 'error' order by id desc limit 15`,
      sql<{ username: string; n: number; cost: number }[]>`
        select u.username::text as username, count(*)::int as n, coalesce(sum(r.cost_usd), 0)::float as cost from ai_requests r join users u on u.id = r.user_id
        where r.created_at > now() - interval '30 days' group by 1 order by 3 desc, 2 desc limit 10`,
    ]);
    const usd = (n: number) => (n === 0 ? "$0.00" : n < 0.01 ? "<$0.01" : `$${n.toFixed(2)}`);
    const kindLabel = (k: string) => ({ plan_day: "Plan my day", weekly_review: "Weekly review", next_step: "Next step", breakdown: "Task breakdown", prioritize: "Prioritise", behind: "Behind schedule", report: "End-of-day report", chat: "Chat" } as Record<string, string>)[k] ?? (k[0].toUpperCase() + k.slice(1).replace(/_/g, " "));
    body = (
      <div className="space-y-4">
        {!aiConfigured() ? <div role="note" className="flex items-start gap-3 rounded-2xl border border-z-orange/30 bg-z-orange/[0.07] p-4 text-[13.5px] text-fg-2"><Bot className="mt-0.5 size-4 shrink-0 text-z-orange" />No AI key is set (ANTHROPIC_API_KEY or GEMINI_API_KEY), so every request uses the offline planner (no cost). Requests are still logged here.</div> : null}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Requests (30 days)", String(tot.n)], ["Model / offline planner", `${tot.ai} / ${tot.planner}`], ["Cost (30 days)", usd(tot.cost)], ["Cost today", usd(tot.cost_today)],
            ["Input / output tokens", `${tot.tin.toLocaleString()} / ${tot.tout.toLocaleString()}`], ["Avg. model latency", tot.avg_ms ? `${(tot.avg_ms / 1000).toFixed(1)} s` : "–"], ["Errors / refusals", `${tot.errors} / ${tot.refused}`], ["Blocked by daily limit", String(tot.quota)]].map(([l, v]) => (
            <Card key={l} className="p-4"><p className="text-[12px] text-muted">{l}</p><p className="mt-1 text-xl font-semibold tabular-nums">{v}</p></Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5"><CardHeader title="By request type" subtitle="Requests and cost, 30 days." />
            <ul className="space-y-1.5 text-[13.5px]">{byKind.map((k) => <li key={k.kind} className="flex justify-between gap-3" data-kind={k.kind}><span>{kindLabel(k.kind)}</span><span className="tabular-nums text-muted">{k.n}{k.cached ? ` (${k.cached} cached)` : ""}{k.errors ? ` · ${k.errors} errors` : ""} · {usd(k.cost)}</span></li>)}</ul>
          </Card>
          <Card className="p-5"><CardHeader title="Last 14 days" subtitle="Requests and cost per day." />
            <ul className="space-y-1.5 text-[13.5px]">{byDay.map((d) => <li key={d.day} className="flex justify-between"><span>{fmtDate(`${d.day}T12:00:00Z`)}</span><span className="tabular-nums text-muted">{d.n} · {usd(d.cost)}</span></li>)}</ul>
          </Card>
          <Card className="p-5"><CardHeader title="Top users by cost" subtitle="Spot abuse; limits are per plan." />
            <ul className="space-y-1.5 text-[13.5px]">{top.map((t) => <li key={t.username} className="flex justify-between"><span>@{t.username}</span><span className="tabular-nums text-muted">{t.n} · {usd(t.cost)}</span></li>)}</ul>
          </Card>
        </div>
        <Card className="p-5"><CardHeader title="Recent errors" subtitle="The latest failed model requests." />
          {errors.length === 0 ? <p className="text-[13.5px] text-muted">No errors.</p> : (
            <ul className="divide-y divide-line text-[13px]">{errors.map((e, i) => <li key={i} className="py-2"><span className="text-muted">{fmtDateTime(e.created_at)} · {e.kind} · {e.model ?? ""}</span><p className="mt-0.5 font-mono text-[12px]">{e.error}</p></li>)}</ul>
          )}
        </Card>
      </div>
    );
  } else if (tab === "schools") {
    const schools = await sql<{ id: string; name: string; owner: string; email: string; teachers: number; classes: number; trial_ends_at: string; active_until: string; active: boolean; created_at: string }[]>`
      select s.id::text as id, s.name, u.display_name as owner, u.email::text as email,
        (select count(*)::int from school_members m where m.school_id = s.id) as teachers,
        (select count(*)::int from classes c join school_members m on m.user_id = c.teacher_id where m.school_id = s.id and c.archived_at is null) as classes,
        s.trial_ends_at::text as trial_ends_at, s.active_until::text as active_until, s.active_until > now() as active, s.created_at::text as created_at
      from schools s join users u on u.id = s.owner_id order by s.created_at desc limit 200`;
    body = (
      <Card className="p-5">
        <CardHeader title={`ZERLAY EDU schools (${schools.length})`} subtitle="Each school gets a free 30-day trial when it is created. Extend access here only after an agreement with the school; payment is arranged outside the app for now." />
        {!schools.length ? <p className="text-[14px] text-muted">No schools yet.</p> : (
          <ul className="divide-y divide-line">
            {schools.map((s) => (
              <li key={s.id} className="py-3 text-[13.5px]">
                <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{s.name}</p>{s.active ? <Pill tone="green">{s.active_until === s.trial_ends_at ? "Trial" : "Active"}</Pill> : <Pill tone="neutral">Ended</Pill>}</div>
                <p className="mt-0.5 text-[12.5px] text-muted">Owner {s.owner} ({s.email}) · {s.teachers} teachers · {s.classes} active classes · created {fmtDate(s.created_at)} · {s.active ? "access until" : "ended"} {fmtDate(s.active_until)}</p>
                <div className="mt-2"><SchoolAccess id={s.id} name={s.name} /></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  } else if (tab === "payments") {
    const mode = paymentMode();
    const money = (minor: number, cur: string) => new Intl.NumberFormat("en", { style: "currency", currency: cur, currencyDisplay: "code" }).format(minor / 100);
    const [revenue, orders, events] = await Promise.all([
      sql<{ provider: string; currency: string; gross: number; refunded: number; n: number }[]>`
        select provider, upper(currency) as currency,
          coalesce(sum(amount_cents) filter (where kind = 'charge' and status = 'paid'), 0)::int as gross,
          coalesce(sum(amount_cents) filter (where kind = 'refund'), 0)::int as refunded,
          count(*) filter (where kind = 'charge' and status = 'paid')::int as n
        from payments group by 1, 2 order by 1, 2`,
      sql<{ id: string; username: string; provider: string; tier: string; billing_interval: string; amount_minor: number; currency: string; status: string; failure_reason: string | null; created_at: string }[]>`
        select o.id::text as id, u.username, o.provider, o.tier, o.billing_interval, o.amount_minor, o.currency, o.status, o.failure_reason, o.created_at::text as created_at
        from payment_orders o join users u on u.id = o.user_id order by o.created_at desc limit 50`,
      sql<{ id: string; provider: string; event_key: string | null; verified: boolean; outcome: string; detail: Record<string, unknown>; received_at: string }[]>`
        select id::text as id, provider, event_key, verified, outcome, detail, received_at::text as received_at from payment_events order by id desc limit 50`,
    ]);
    const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
    const tone = (s: string) => (s === "paid" || s === "activated" ? "green" : s === "pending" ? "neutral" : s === "refunded" || s === "duplicate" || s === "ignored" || s === "already_final" ? "violet" : "pink") as "green" | "neutral" | "violet" | "pink";
    body = (
      <div className="space-y-4">
        <Card className="p-5"><CardHeader title="Payment providers" subtitle={`Checkout in use: ${mode.kind === "prepaid" ? mode.provider.label : mode.kind === "stripe" ? "Stripe" : "none (paid plans not on sale)"}. Set with PAYMENT_PROVIDER.`} />
          <ul className="space-y-3 text-[13.5px]">{Object.values(PREPAID_PROVIDERS).map((p) => (
            <li key={p.id} className="grid gap-0.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4"><strong className="font-medium">{p.label}</strong><span className="text-muted">{p.status()}</span></li>
          ))}<li className="grid gap-0.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4"><strong className="font-medium">Stripe</strong><span className="text-muted">{stripeConfigured() ? `Configured${stripeTestMode() ? " (test mode)" : ""}` : "Not configured"}</span></li></ul>
        </Card>
        <Card className="p-5"><CardHeader title="Revenue from verified payments" subtitle="Only payments confirmed by a signed provider notification (or Stripe webhook) are counted. Sandbox rows are test data." />
          {revenue.length === 0 ? <p className="text-[13.5px] text-muted">No payments yet.</p> : (
            <ul className="divide-y divide-line text-[13.5px]">{revenue.map((r) => (
              <li key={r.provider + r.currency} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"><span><span className="capitalize">{r.provider}</span>{r.provider === "sandbox" ? " (test)" : ""} <span className="text-muted">· {r.n} paid</span></span><span className="tabular-nums"><span className="font-medium">{money(r.gross - r.refunded, r.currency)}</span> net <span className="whitespace-nowrap text-muted">· {money(r.refunded, r.currency)} refunded</span></span></li>
            ))}</ul>
          )}
        </Card>
        <Card className="p-5"><CardHeader title="Orders" subtitle="One row per checkout attempt. Amounts are fixed when the order is created." />
          <div className="text-[13px]">
            <div className="hidden grid-cols-[150px_minmax(0,1fr)_120px_100px_80px_minmax(0,1.2fr)_84px] gap-4 border-b border-line py-2 text-[12.5px] text-muted lg:grid">
              <span>Created</span><span>User</span><span>Plan</span><span>Amount</span><span>Provider</span><span>Status</span><span className="sr-only">Actions</span>
            </div>
            <ul className="divide-y divide-line">{orders.map((o) => (
              <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 lg:grid-cols-[150px_minmax(0,1fr)_120px_100px_80px_minmax(0,1.2fr)_84px]">
                <span className="whitespace-nowrap tabular-nums text-muted">{fmtDateTime(o.created_at)}</span>
                <span className="row-span-3 flex min-h-8 items-center self-start justify-self-end lg:order-last lg:row-span-1 lg:self-center">{o.status === "paid" ? <RefundButton id={o.id} label={`${money(o.amount_minor, o.currency)} from @${o.username} via ${o.provider}`} /> : null}</span>
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-1 lg:contents">
                  <span className="truncate font-medium lg:font-normal">@{o.username}</span>
                  <span className="whitespace-nowrap text-muted lg:text-fg"><span className="lg:hidden">· </span><span className="capitalize">{o.tier}</span> · {o.billing_interval}</span>
                  <span className="basis-full whitespace-nowrap tabular-nums lg:basis-auto">{money(o.amount_minor, o.currency)}<span className="text-muted lg:hidden"> · {o.provider}</span></span>
                  <span className="hidden lg:block">{o.provider}</span>
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-1.5"><Pill tone={tone(o.status)}>{cap(o.status)}</Pill>{o.failure_reason ? <span className="text-[12px] text-muted">{o.failure_reason}</span> : null}</span>
              </li>
            ))}</ul>
          </div>
        </Card>
        <Card className="p-5"><CardHeader title="Notification log" subtitle="Every notification received, including rejected ones (bad signature, unknown order, amount mismatch)." />
          {events.length === 0 ? <p className="py-6 text-center text-[13.5px] text-muted">No notifications received yet.</p> : null}
          <ul className="divide-y divide-line text-[13px]">{events.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_150px]">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">{e.provider} <span className="max-w-[11ch] truncate font-mono text-[12px] text-muted sm:max-w-[24ch]" title={e.event_key ?? undefined}>{e.event_key ?? "no id"}</span>{e.verified ? <Pill tone="green">Signed</Pill> : <Pill tone="pink">Unverified</Pill>}{typeof e.detail.reason === "string" ? <span className="text-[12px] text-muted">{e.detail.reason}</span> : null}</span>
              <Pill tone={tone(e.outcome)}>{cap(e.outcome.replace(/_/g, " "))}</Pill>
              <span className="col-span-2 whitespace-nowrap text-[12px] tabular-nums text-muted sm:col-span-1 sm:text-right">{fmtDateTime(e.received_at)}</span>
            </li>
          ))}</ul>
        </Card>
      </div>
    );
  } else if (tab === "rewards") {
    const rows = await sql<{ id: string; name: string; description: string; category: string; price_xp: number; tier_required: string; preview: Record<string, unknown>; active: boolean; min_level: number; sold: number }[]>`
      select s.*, (select count(*)::int from purchases p where p.item_id = s.id) as sold from store_items s order by s.sort, s.created_at`;
    body = (
      <Card className="p-5"><CardHeader title="Rewards store" subtitle="Items are unlocked with XP only. Plan-exclusive items are included with subscriptions and can’t be sold for XP." action={<ItemEditor />} />
        <ul className="divide-y divide-line">{rows.map((i) => (
          <AdminRow key={i.id} title={i.name} meta={[i.category, i.tier_required === "free" ? `${i.price_xp} XP` : `${i.tier_required} exclusive`, ...(i.min_level > 1 ? [`level ${i.min_level}+`] : []), `${i.sold} unlocked`]} active={i.active} action={<ItemEditor item={i} />} />
        ))}</ul>
      </Card>
    );
  } else if (tab === "config") {
    body = (
      <Card className="p-5"><CardHeader title="XP, levels & plans" subtitle="Changes apply within 30 seconds. Existing XP is never recalculated." />
        <ConfigEditor xp={cfg.xp as unknown as Record<string, number>} levels={cfg.levels}
          plans={Object.fromEntries(TIERS.map((t) => [t, { priceMonthly: cfg.plans[t].priceMonthly, priceHalfYear: cfg.plans[t].priceHalfYear, priceYearly: cfg.plans[t].priceYearly, localPriceMonthly: cfg.plans[t].localPriceMonthly, localPriceHalfYear: cfg.plans[t].localPriceHalfYear, localPriceYearly: cfg.plans[t].localPriceYearly, aiDaily: cfg.plans[t].aiDaily, maxProjects: cfg.plans[t].maxProjects, analyticsDays: cfg.plans[t].analyticsDays }]))} />
      </Card>
    );
  } else if (tab === "reports") {
    const rows = await sql<{ id: string; reason: string; status: string; created_at: string; reporter: string; target: string; target_username: string }[]>`
      select r.id::text as id, r.reason, r.status, r.created_at::text as created_at, a.username::text as reporter, b.display_name as target, b.username::text as target_username
      from reports r join users a on a.id = r.reporter_id join users b on b.id = r.target_user order by (r.status = 'open') desc, r.created_at desc limit 100`;
    body = (
      <Card className="p-5"><CardHeader title="Reports" subtitle="Profiles reported by users." />
        {rows.length === 0 ? <div className="grid place-items-center gap-2 py-12 text-center"><span className="grid size-11 place-items-center rounded-xl bg-fg/[0.05] text-muted"><Flag className="size-5" /></span><p className="font-medium">No open reports</p><p className="max-w-sm text-[13px] text-muted">When someone reports a profile, it shows up here for review.</p></div> : <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-[13.5px]">
            <span className="min-w-0 flex-1"><strong>{r.target}</strong> <Link href={`/u/${r.target_username}`} className="text-violet-3">@{r.target_username}</Link> <span className="text-muted">reported by @{r.reporter} · {fmtDateTime(r.created_at)}</span><span className="mt-1 block text-fg-2">{r.reason}</span></span>
            {r.status === "open" ? <ReportActions id={r.id} /> : <Pill tone="neutral">{r.status}</Pill>}
          </li>
        ))}</ul>}
      </Card>
    );
  } else if (tab === "audit") {
    const rows = await sql<{ id: string; action: string; target: string | null; detail: Record<string, unknown>; created_at: string; admin: string }[]>`
      select a.id::text as id, a.action, a.target, a.detail, a.created_at::text as created_at, u.username::text as admin from admin_audit a join users u on u.id = a.admin_id order by a.id desc limit 100`;
    body = (
      <Card className="p-5"><CardHeader title="Audit log" subtitle="Every admin action, newest first." />
        <ul className="divide-y divide-line">{rows.map((r) => (
          <li key={r.id} className="grid gap-0.5 py-2.5 text-[13px] sm:grid-cols-[minmax(0,1fr)_150px] sm:gap-x-4">
            <span className="min-w-0"><strong className="font-medium">@{r.admin}</strong> <span className="text-fg-2">{r.action.replace(/_/g, " ")}</span>{r.target ? <span className="ml-1.5 font-mono text-[12px] text-muted" title={r.target}>{r.target.length > 24 ? `${r.target.slice(0, 8)}…` : r.target}</span> : null}</span>
            <span className="whitespace-nowrap text-[12px] tabular-nums text-muted sm:text-right">{fmtDateTime(r.created_at)}</span>
            {Object.keys(r.detail ?? {}).length ? <code className="block truncate text-[11.5px] text-subtle sm:col-span-2">{JSON.stringify(r.detail)}</code> : null}
          </li>
        ))}</ul>
      </Card>
    );
  }

  return (
    <main id="main" className="zapp min-h-dvh" data-theme="dark">
      <header className="border-b border-line bg-ink-900/80">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-4 sm:px-6">
          <ShieldCheck className="size-5 text-violet-3" /><span className="font-semibold">ZERLAY Admin</span>
          <Link href="/app" className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-4" />Back to app</Link>
        </div>
      </header>
      <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
        <ScrollRow as="nav" className="mb-6" label="Admin sections">
          {TABS.map(([t, label, I]) => (
            <Link key={t} href={`/admin?tab=${t}`} aria-current={tab === t ? "page" : undefined} className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] ${tab === t ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}><I className="size-3.5" />{label}</Link>
          ))}
        </ScrollRow>
        {body}
      </div>
    </main>
  );
}
