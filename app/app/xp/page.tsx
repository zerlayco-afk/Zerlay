import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Zap } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { Card, PageHeader, EmptyState } from "@/components/app/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "XP history" };
const LABEL: Record<string, string> = {
  task_complete: "Task completed", daily_bonus: "All daily tasks completed", weekly_goal: "Weekly goal reached", streak_7: "Streak milestone",
  achievement: "Achievement", project_complete: "Project finished", focus_session: "Focus session", challenge: "Challenge reward", purchase: "Store purchase", admin_adjust: "Adjustment by ZERLAY",
};

export default async function XpPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const type = sp.type === "earned" || sp.type === "spent" ? sp.type : "all";
  const page = Math.max(1, Number(sp.page) || 1);
  const rows = await sql<{ id: string; amount: number; reason: string; meta: Record<string, string>; created_at: string; title: string | null }[]>`
    select x.id::text as id, x.amount, x.reason, x.meta, x.created_at::text as created_at,
      coalesce((select t.title from tasks t where t.id::text = x.meta->>'task'), (select a.name from achievements a where 'ach:' || a.id = x.ref_key)) as title
    from xp_transactions x where x.user_id = ${user.id}
      ${type === "earned" ? sql`and x.amount > 0` : type === "spent" ? sql`and x.amount < 0` : sql``}
    order by x.id desc limit 51 offset ${(page - 1) * 50}`;
  const [{ earned, spent }] = await sql<{ earned: number; spent: number }[]>`
    select coalesce(sum(amount) filter (where amount > 0), 0)::int as earned, coalesce(-sum(amount) filter (where amount < 0), 0)::int as spent from xp_transactions where user_id = ${user.id}`;
  const more = rows.length > 50;
  return (
    <>
      <PageHeader title="XP history" subtitle="Every XP change on your account. XP is a progress currency and has no cash value." />
      <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        {[["Balance", user.xp_balance, "text-violet-3"], ["Earned (lifetime)", earned, "text-z-green"], ["Spent in store", spent, "text-z-orange"]].map(([l, v, c]) => (
          <Card key={l as string} className="p-3 sm:p-4"><p className="text-[11.5px] text-muted sm:text-[12.5px]">{l}</p><p className={`mt-1 text-lg font-semibold tabular-nums sm:text-2xl ${c}`}>{(v as number).toLocaleString()}</p></Card>
        ))}
      </div>
      <div className="mb-3 flex gap-1">
        {["all", "earned", "spent"].map((t) => <Link key={t} href={`/app/xp?type=${t}`} className={`h-8 rounded-full border px-3.5 text-[13px] leading-8 ${type === t ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted"}`}>{t[0].toUpperCase() + t.slice(1)}</Link>)}
      </div>
      {rows.length === 0 ? <EmptyState icon={<Zap className="size-5" />} title="No XP activity yet" body="Focus on a task in Execution Mode, then complete it to earn your first XP." /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
          {rows.slice(0, 50).map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${r.amount > 0 ? "bg-z-green/12 text-z-green" : "bg-z-orange/12 text-z-orange"}`}>{r.amount > 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{LABEL[r.reason] ?? r.reason}{r.title ? `: ${r.title}` : r.meta?.name ? `: ${r.meta.name}` : ""}</span>
                <span className="text-[12px] text-subtle">{fmtDateTime(r.created_at, user.timezone)}</span>
              </span>
              <span className={`font-medium tabular-nums ${r.amount > 0 ? "text-z-green" : "text-z-orange"}`}>{r.amount > 0 ? "+" : ""}{r.amount}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-between text-[13px]">
        {page > 1 ? <Link href={`/app/xp?type=${type}&page=${page - 1}`} className="text-violet-3">← Newer</Link> : <span />}
        {more ? <Link href={`/app/xp?type=${type}&page=${page + 1}`} className="text-violet-3">Older →</Link> : null}
      </div>
    </>
  );
}
