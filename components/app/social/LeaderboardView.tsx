"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fmtNum } from "@/lib/i18n/locale";
import { Medal, Search, UserPlus, Check, X, Users, Swords, Plus, EyeOff, Crown } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, Pill } from "@/components/app/ui";
import { UserAvatar } from "@/components/app/UserAvatar";
import { useFeedback } from "@/components/app/RewardProvider";
import { createCompetition, removeFriend, respondCompetition, respondFriendRequest, searchUsers, sendFriendRequest } from "@/lib/actions/social";
import { ScrollRow } from "@/components/app/ScrollRow";

type Row = { id: string; username: string; display_name: string; xp: number; rank: number; avatar: Record<string, unknown> | null; frame: Record<string, unknown> | null; me: boolean };
type Person = { fid: string; id: string; username: string; display_name: string };
type Comp = { id: string; name: string; starts_on: string; ends_on: string; my_status: string; owner: string };
type Standing = { period: string; rank: number; total: number; xp: number; toNext: number | null; topPercent: number };
/** Numbers formatted the same on the server and in every browser. */
function useNum() { const lc = useLocale(); return (n: number) => fmtNum(n, lc); }

/** Your place among every ZERLAY user, for the selected period, with the other periods alongside. */
function YourPlace({ standings, period }: { standings: Standing[]; period: string }) {
  const t = useTranslations("lb");
  const num = useNum();
  const cur = standings.find((s) => s.period === period) ?? standings[0];
  if (!cur) return null;
  return (
    <Card className="mb-5 p-5" aria-labelledby="your-place">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-60">
          <p id="your-place" className="flex items-center gap-1.5 text-[12.5px] text-muted"><Crown className="size-3.5 text-violet-3" aria-hidden="true" />{t("yourPlace", { period: t(`period.${cur.period}`).toLocaleLowerCase() })}</p>
          <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight">#{num(cur.rank)}<span className="ml-2 text-base font-normal text-muted">{t("of", { n: num(cur.total) })}</span></p>
          <p className="mt-1.5 text-[13px] text-fg-2">
            {cur.xp === 0 ? t("getOn") : cur.rank === 1 ? t("first") : t.rich("top", { pct: cur.topPercent, xp: num(cur.toNext ?? 0), b: (c) => <span className="tabular-nums">{c}</span> })}
          </p>
        </div>
        <ul className="grid flex-1 basis-72 grid-cols-3 gap-2" aria-label={t("byPeriod")}>
          {standings.map((s) => (
            <li key={s.period} className={`rounded-xl border px-3 py-2.5 ${s.period === cur.period ? "border-violet/40 bg-violet/[0.07]" : "border-line"}`}>
              <p className="text-[11.5px] text-muted">{t(`period.${s.period}`)}</p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums">#{num(s.rank)}</p>
              <p className="text-[11.5px] tabular-nums text-muted">{num(s.xp)} XP</p>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function Board({ rows, empty }: { rows: Row[]; empty: string }) {
  const t = useTranslations("lb");
  const num = useNum();
  if (!rows.length) return <EmptyState icon={<Medal className="size-5" />} title={t("noRank")} body={empty} />;
  const podium = rows.slice(0, 3);
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 items-end gap-3" aria-label={t("top3")}>
        {[podium[1], podium[0], podium[2]].map((r, i) => r ? (
          <li key={r.id} className={`flex flex-col items-center rounded-2xl border p-4 text-center ${r.me ? "border-violet/50 bg-violet/[0.07]" : "border-line bg-ink-900"} ${i === 1 ? "pb-6" : ""}`}>
            <span className={`mb-2 grid size-7 place-items-center rounded-full text-[12px] font-bold ${r.rank === 1 ? "bg-yellow-400 text-[#141019]" : r.rank === 2 ? "bg-slate-300 text-[#141019]" : "bg-orange-400 text-[#141019]"}`}>{r.rank}</span>
            <UserAvatar name={r.display_name} avatar={r.avatar ?? undefined} frame={r.frame ?? undefined} size={i === 1 ? 64 : 52} />
            <Link href={`/u/${r.username}`} className="mt-2 line-clamp-2 max-w-full break-words text-center text-[13.5px] font-medium hover:underline">{r.display_name}</Link>
            <span className="text-[12px] text-muted tabular-nums">{num(r.xp)} XP</span>
          </li>
        ) : <li key={i} />)}
      </ol>
      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line" aria-label={t("rankings")}>
        {rows.map((r) => (
          <li key={r.id} className={`flex items-center gap-3 px-4 py-2.5 ${r.me ? "bg-violet/[0.07]" : ""}`}>
            {rows.filter((o) => o.rank === r.rank).length > 1 ? <span className="w-8 text-right font-mono text-[13px] text-muted tabular-nums" title={t("tied", { n: r.rank })}><span aria-hidden="true">=</span>{r.rank}<span className="sr-only">{t("tiedSr")}</span></span> : <span className="w-8 text-right font-mono text-[13px] text-muted tabular-nums">{r.rank}</span>}
            <UserAvatar name={r.display_name} avatar={r.avatar ?? undefined} frame={r.frame ?? undefined} size={30} />
            <Link href={`/u/${r.username}`} className="min-w-0 flex-1 truncate text-[14px] hover:underline">{r.display_name} <span className="text-muted">@{r.username}</span>{r.me ? <span className="ml-1.5 rounded-full bg-violet/15 px-1.5 py-0.5 text-[10.5px] font-medium text-violet-3">{t("you")}</span> : null}</Link>
            <span className="text-[13.5px] font-medium tabular-nums">{num(r.xp)} XP</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function LeaderboardView(p: {
  tab: string; scope: string; period: string; board: Row[]; friends: Person[]; incoming: Person[]; outgoing: Person[];
  competitions: Comp[]; standings: Record<string, Row[]>; today: string; isPublic: boolean; myStanding: Standing[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const t = useTranslations("lb");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; username: string; display_name: string; relation: string | null }[] | null>(null);
  const [creating, setCreating] = useState(false);
  const nav = (next: Record<string, string>) => {
    const sp = new URLSearchParams({ tab: p.tab, scope: p.scope, period: p.period, ...next });
    router.push(`/app/leaderboard?${sp.toString()}`);
  };
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg?: string, after?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { toast("error", (r as { error: string }).error); return; }
    if (msg) toast("success", msg);
    after?.();
    router.refresh();
  });
  const search = (e: FormEvent) => { e.preventDefault(); start(async () => { const r = await searchUsers(q); if (!r.ok) toast("error", r.error); else setResults(r.data); }); };

  function newComp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(() => createCompetition({ name: String(f.get("name")), startsOn: String(f.get("start")), endsOn: String(f.get("end")), invite: f.getAll("invite").map(String) }), t("created"), () => setCreating(false));
  }

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ScrollRow className="mb-5" role="tablist" label={t("sections")}>
        {[["rankings", Medal], ["friends", Users], ["competitions", Swords]].map(([id, I]) => {
          const Icon = I as typeof Medal;
          return (
            <button key={id as string} role="tab" aria-selected={p.tab === id} type="button" onClick={() => nav({ tab: id as string })}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] sm:px-4 ${p.tab === id ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>
              <Icon className="size-3.5 max-[400px]:hidden" />{t(`tab.${id as string}`)}{id === "friends" && p.incoming.length ? <span className="rounded-full bg-z-pink px-1.5 text-[10px] font-bold text-white">{p.incoming.length}</span> : null}
            </button>
          );
        })}
      </ScrollRow>

      {p.tab === "rankings" ? (
        <>
          <YourPlace standings={p.myStanding} period={p.period} />
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="flex rounded-xl border border-line p-1" role="group" aria-label={t("scope")}>
              {[["global", t("global")], ["friends", t("friendsS")]].map(([v, l]) => <button key={v} type="button" aria-pressed={p.scope === v} onClick={() => nav({ scope: v })} className={`min-h-11 rounded-lg px-3 py-1 text-[13px] sm:min-h-0 ${p.scope === v ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>{l}</button>)}
            </div>
            <div className="flex rounded-xl border border-line p-1" role="group" aria-label={t("periodL")}>
              {(["week", "month", "all"] as const).map((v) => [v, t(`period.${v}`)]).map(([v, l]) => <button key={v} type="button" aria-pressed={p.period === v} onClick={() => nav({ period: v })} className={`min-h-11 rounded-lg px-3 py-1 text-[13px] sm:min-h-0 ${p.period === v ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>{l}</button>)}
            </div>
          </div>
          {!p.isPublic && p.scope === "global" ? <p className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] text-muted"><EyeOff className="size-3.5" />{t("private")}</p> : null}
          <Board rows={p.board} empty={p.scope === "friends" ? t("emptyFriends") : t("emptyGlobal")} />
        </>
      ) : null}

      {p.tab === "friends" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5" aria-labelledby="find">
            <CardHeader id="find" title={t("find")} subtitle={t("findSub")} />
            <form onSubmit={search} className="flex gap-2">
              <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("username")} aria-label={t("searchL")} className="pl-9" /></div>
              <Button type="submit" variant="secondary" loading={pending}>{t("search")}</Button>
            </form>
            {results ? (
              <ul className="mt-3 space-y-2">
                {results.length === 0 ? <li className="text-[13px] text-muted">{t("none")}</li> : results.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                    <UserAvatar name={r.display_name} size={30} />
                    <Link href={`/u/${r.username}`} className="min-w-0 flex-1 truncate text-[13.5px] hover:underline">{r.display_name} <span className="text-muted">@{r.username}</span></Link>
                    {r.relation === "friend" ? <Pill tone="green">{t("isFriend")}</Pill> : r.relation === "sent" ? <Pill tone="neutral">{t("requested")}</Pill> : (
                      <Button size="sm" onClick={() => run(() => sendFriendRequest(r.id), r.relation === "received" ? t("nowFriends") : t("sent"), () => setResults((x) => x?.map((y) => y.id === r.id ? { ...y, relation: "sent" } : y) ?? null))}><UserPlus className="size-3.5" />{r.relation === "received" ? t("accept") : t("add")}</Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
          <Card className="p-5" aria-labelledby="reqs">
            <CardHeader id="reqs" title={t("requests")} />
            {p.incoming.length === 0 && p.outgoing.length === 0 ? <p className="text-[13px] text-muted">{t("noReq")}</p> : null}
            <ul className="space-y-2">
              {p.incoming.map((r) => (
                <li key={r.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                  <UserAvatar name={r.display_name} size={30} /><span className="min-w-0 flex-1 truncate text-[13.5px]">{r.display_name} <span className="text-muted">@{r.username}</span></span>
                  <Button size="sm" onClick={() => run(() => respondFriendRequest(r.fid, true), t("friendAdded"))} aria-label={t("acceptL", { name: r.display_name })}><Check className="size-3.5" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => run(() => respondFriendRequest(r.fid, false))} aria-label={t("declineL", { name: r.display_name })}><X className="size-3.5" /></Button>
                </li>
              ))}
              {p.outgoing.map((r) => (
                <li key={r.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-[13.5px] text-muted">
                  <UserAvatar name={r.display_name} size={30} /><span className="flex-1 truncate">{t("waiting", { name: r.display_name })}</span>
                  <Button size="sm" variant="ghost" onClick={() => run(() => removeFriend(r.fid))}>{t("cancel")}</Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5 lg:col-span-2" aria-labelledby="fl">
            <CardHeader id="fl" title={t("friendsN", { n: p.friends.length })} />
            {p.friends.length === 0 ? <p className="text-[13px] text-muted">{t("noFriends")}</p> : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {p.friends.map((f) => (
                  <li key={f.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                    <UserAvatar name={f.display_name} size={30} />
                    <Link href={`/u/${f.username}`} className="min-w-0 flex-1 truncate text-[13.5px] hover:underline">{f.display_name} <span className="text-muted">@{f.username}</span></Link>
                    <Button size="sm" variant="ghost" onClick={() => run(() => removeFriend(f.fid), t("removed"))}>{t("remove")}</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {p.tab === "competitions" ? (
        <>
          <div className="mb-4 flex justify-end"><Button onClick={() => setCreating(true)} disabled={!p.friends.length} title={p.friends.length ? undefined : t("addFirst")}><Plus className="size-4" />{t("newComp")}</Button></div>
          {p.competitions.length === 0 ? (
            <EmptyState icon={<Swords className="size-5" />} title={t("noComp")} body={t("noCompBody")} />
          ) : (
            <div className="space-y-4">
              {p.competitions.map((c) => (
                <Card key={c.id} className="p-5">
                  <CardHeader title={c.name} subtitle={t("compSub", { from: c.starts_on, to: c.ends_on, owner: c.owner })}
                    action={c.my_status === "invited" ? (
                      <span className="flex gap-2"><Button size="sm" onClick={() => run(() => respondCompetition(c.id, true), t("joined"))}>{t("join")}</Button><Button size="sm" variant="ghost" onClick={() => run(() => respondCompetition(c.id, false))}>{t("decline")}</Button></span>
                    ) : c.ends_on < p.today ? <Pill tone="neutral"><Crown className="size-3" />{t("finished")}</Pill> : <Pill tone="green">{t("live")}</Pill>} />
                  {c.my_status === "joined" ? <Board rows={p.standings[c.id] ?? []} empty={t("noXp")} /> : <p className="text-[13px] text-muted">{t("joinToSee")}</p>}
                </Card>
              ))}
            </div>
          )}
          <Modal open={creating} onClose={() => setCreating(false)} title={t("newComp")}>
            <form onSubmit={newComp} className="space-y-4">
              <Field label={t("name")} htmlFor="c-name"><Input id="c-name" name="name" required maxLength={60} placeholder={t("namePh")} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("starts")} htmlFor="c-start"><Input id="c-start" name="start" type="date" required defaultValue={p.today} /></Field>
                <Field label={t("ends")} htmlFor="c-end"><Input id="c-end" name="end" type="date" required /></Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-fg-2">{t("invite")}</legend>
                <ul className="max-h-48 space-y-1 overflow-y-auto">
                  {p.friends.map((f) => (
                    <li key={f.id}><label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13.5px] hover:bg-fg/[0.04]"><input type="checkbox" name="invite" value={f.id} className="accent-violet" />{f.display_name} <span className="text-muted">@{f.username}</span></label></li>
                  ))}
                </ul>
              </fieldset>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCreating(false)}>{t("cancel")}</Button><Button type="submit" loading={pending}>{t("create")}</Button></div>
            </form>
          </Modal>
        </>
      ) : null}
    </>
  );
}
