import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { fmtNum, intlLocale, levelKey } from "@/lib/i18n/locale";
import { catalogText } from "@/lib/i18n/catalog";
import Link from "next/link";
import { ArrowDownRight, Clock3, Timer, Zap, CalendarDays, CalendarRange, Trophy, Wallet } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { focusTiers, getConfig, levelInfo } from "@/lib/server/config";
import { localDay, weekStart } from "@/lib/server/time";
import { Card, PageHeader, EmptyState, ProgressBar } from "@/components/app/ui";
import { fmtDateTime } from "@/lib/format";
import { currentBet } from "@/lib/server/xpuses";
import { getShell } from "@/lib/server/queries";
import { XpUses } from "@/components/app/xp/XpUses";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("xp"))("title") };
}

type Row = { id: string; amount: number; reason: string; meta: Record<string, string>; created_at: string; title: string | null; task: string | null; minutes: number | null };

export default async function XpPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const type = sp.type === "focus" || sp.type === "earned" || sp.type === "spent" ? sp.type : "all";
  const page = Math.max(1, Number(sp.page) || 1);
  const today = localDay(user.timezone);
  const cfg = await getConfig();
  const lvl = levelInfo(user.xp_lifetime, cfg.levels);
  const [t, tl, locale] = await Promise.all([getTranslations("xp"), getTranslations(), getLocale()]);
  const loc = intlLocale(locale);
  const num = (n: number) => n.toLocaleString(loc);
  const lvName = (n: number, name: string) => { const k = levelKey(n, name); return k ? tl(k) : name; };
  const fmtMin = (sec: number) => { const m = Math.round(sec / 60); return m < 60 ? t("min", { n: m }) : m % 60 ? t("hm", { h: Math.floor(m / 60), m: m % 60 }) : t("h", { h: m / 60 }); };

  const [bet, shell, rows, [stats], [focus]] = await Promise.all([
    currentBet(user.id, user.timezone),
    getShell(user),
    sql<Row[]>`
      select x.id::text as id, x.amount, x.reason, x.meta, x.created_at::text as created_at,
        (select a.name from achievements a where 'ach:' || a.id = x.ref_key) as title,
        coalesce((select t.title from tasks t where t.id::text = x.meta->>'task' and t.user_id = x.user_id),
                 (select t.title from focus_sessions f join tasks t on t.id = f.task_id where f.id::text = x.meta->>'session' and f.user_id = x.user_id)) as task,
        coalesce((x.meta->>'minutes')::int, (select round(f.actual_sec / 60.0)::int from focus_sessions f where f.id::text = x.meta->>'session' and f.user_id = x.user_id)) as minutes
      from xp_transactions x where x.user_id = ${user.id}
        ${type === "focus" ? sql`and x.reason = 'focus_session'` : type === "earned" ? sql`and x.amount > 0` : type === "spent" ? sql`and x.amount < 0` : sql``}
      order by x.created_at desc, x.id desc limit 51 offset ${(page - 1) * 50}`,
    sql<{ today: number; week: number; spent: number }[]>`
      select
        coalesce(sum(amount) filter (where amount > 0 and reason <> 'bet_refund' and (created_at at time zone ${user.timezone})::date = ${today}::date), 0)::int as today,
        coalesce(sum(amount) filter (where amount > 0 and reason <> 'bet_refund' and (created_at at time zone ${user.timezone})::date >= ${weekStart(today)}::date), 0)::int as week,
        coalesce(-sum(amount) filter (where amount < 0 and reason = 'purchase'), 0)::int as spent
      from xp_transactions where user_id = ${user.id}`,
    sql<{ sec: number; sessions: number }[]>`
      select coalesce(sum(actual_sec), 0)::int as sec, count(*) filter (where verified)::int as sessions
      from focus_sessions where user_id = ${user.id} and kind = 'focus' and status = 'completed'`,
  ]);
  const more = rows.length > 50;
  const tiles: [typeof Zap, string, string, string][] = [
    [Zap, t("tTotal"), num(user.xp_lifetime), "text-violet-3"],
    [CalendarDays, t("tToday"), `+${num(stats.today)}`, "text-z-green"],
    [CalendarRange, t("tWeek"), `+${num(stats.week)}`, "text-z-green"],
    [Wallet, t("tBalance"), num(user.xp_balance), "text-fg"],
    [Clock3, t("tFocus"), fmtMin(focus.sec), "text-fg"],
    [Timer, t("tSessions"), num(focus.sessions), "text-fg"],
  ];

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <Card className="flex flex-col p-4 sm:p-5 lg:col-span-5" aria-labelledby="lvl">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Trophy className="size-3.5 text-yellow-500" aria-hidden="true" />{t("current")}</p>
          <p id="lvl" className="mt-1.5 text-2xl font-semibold">{t("levelLine", { n: lvl.level, name: lvName(lvl.level, lvl.name) })}</p>
          <ProgressBar value={lvl.progress * 100} className="mt-3" label={t("toNext")} />
          <p className="mt-2 text-[12.5px] text-muted">{lvl.next ? t("xpTo", { xp: num(lvl.next - user.xp_lifetime), name: lvName(lvl.level + 1, lvl.nextName ?? "") }) : t("top")}{stats.spent ? t("spent", { xp: num(stats.spent) }) : ""}</p>
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[12px] text-muted">{t("perSession")}</p>
            <ul className="mt-2 grid grid-cols-5 gap-1.5" aria-label={t("perLen")}>
              {focusTiers(cfg.xp).map((x) => <li key={x.min} className="flex flex-col items-center rounded-lg border border-line py-1.5 text-[11.5px] tabular-nums leading-tight text-muted">{t("min", { n: x.min })}<span className="text-[13px] font-semibold text-violet-3">+{x.xp}</span></li>)}
            </ul>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
          {tiles.map(([I, l, v, c]) => (
            <Card key={l} className="flex flex-col justify-between gap-3 p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-[12px] text-muted"><I className="size-3.5 shrink-0 text-violet-3" aria-hidden="true" /><span className="truncate">{l}</span></p>
              <p className={`text-xl font-semibold tabular-nums sm:text-2xl ${c}`}>{v}</p>
            </Card>
          ))}
        </div>
      </div>

      <XpUses balance={user.xp_balance} freezes={user.streak_freezes} streak={shell.streak} bet={bet ? { stake: bet.stake, target: bet.target, status: bet.status, done: bet.done } : null}
        rules={{ freezePrice: cfg.xp.freezePrice, freezeMax: cfg.xp.freezeMax, betMinStake: cfg.xp.betMinStake, betMaxStake: cfg.xp.betMaxStake, betMinTarget: cfg.xp.betMinTarget, betMaxTarget: cfg.xp.betMaxTarget }} />

      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{t("history")}</h2>
        <div className="flex gap-1">
          {(["all", "focus", "earned", "spent"] as const).map((f) => <Link key={f} href={`/app/xp?type=${f}`} className={`h-8 rounded-full border px-3.5 text-[13px] leading-8 ${type === f ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted"}`}>{t(`f.${f}`)}</Link>)}
        </div>
      </div>
      {rows.length === 0 ? <EmptyState icon={<Zap className="size-5" />} title={t("empty")} body={t("emptyBody")} action={<Link href="/app/focus" className="text-[13.5px] text-violet-3 hover:underline">{t("openFocus")}</Link>} /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
          {rows.slice(0, 50).map((r) => {
            const focusRow = r.reason === "focus_session";
            const bonusRow = r.reason === "study_bonus";
            const plan = Number(r.meta?.planBonus) > 0 ? " × " + t("planPart", { plan: String(r.meta.tier).replace(/^./, (c) => c.toUpperCase()), pct: Math.round(Number(r.meta.planBonus) * 100) }) : "";
            const planets = Number(r.meta?.planetBonus) > 0 ? t("planetsPart", { pct: fmtNum(Math.round(Number(r.meta.planetBonus) * 1000) / 10, locale) }) : "";
            const detail = bonusRow ? t("bonusOf", { base: String(r.meta?.base ?? "?"), mult: String(r.meta?.multiplier ?? 1), plan: plan + planets })
              : focusRow ? (r.minutes ? t("min", { n: r.minutes }) : "") : (r.title ? catalogText(r.title, locale) : null) ?? r.task ?? (r.meta?.name ? catalogText(String(r.meta.name), locale) : "");
            return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${r.amount > 0 ? (focusRow ? "bg-violet/12 text-violet-3" : "bg-z-green/12 text-z-green") : "bg-z-orange/12 text-z-orange"}`}>
                  {r.amount < 0 ? <ArrowDownRight className="size-4" /> : focusRow ? <Timer className="size-4" /> : <Zap className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{t.has(`r.${r.reason}`) ? t(`r.${r.reason}`) : r.reason}{detail ? <span className="text-muted">{` · ${detail}`}</span> : null}</span>
                  <span className="block truncate text-[12px] text-subtle">{fmtDateTime(r.created_at, user.timezone, loc)}{focusRow && r.task ? <span className="text-muted">{` · ${r.task}`}</span> : null}</span>
                </span>
                <span className={`font-medium tabular-nums ${r.amount > 0 ? "text-z-green" : "text-z-orange"}`}>{r.amount > 0 ? "+" : ""}{r.amount}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 flex justify-between text-[13px]">
        {page > 1 ? <Link href={`/app/xp?type=${type}&page=${page - 1}`} className="text-violet-3">{t("newer")}</Link> : <span />}
        {more ? <Link href={`/app/xp?type=${type}&page=${page + 1}`} className="text-violet-3">{t("older")}</Link> : null}
      </div>
    </>
  );
}
