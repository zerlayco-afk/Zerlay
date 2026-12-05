"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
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
const PERIOD_LABEL: Record<string, string> = { week: "This week", month: "This month", all: "All time" };

/** Your place among every ZERLAY user, for the selected period, with the other periods alongside. */
function YourPlace({ standings, period }: { standings: Standing[]; period: string }) {
  const cur = standings.find((s) => s.period === period) ?? standings[0];
  if (!cur) return null;
  return (
    <Card className="mb-5 p-5" aria-labelledby="your-place">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-60">
          <p id="your-place" className="flex items-center gap-1.5 text-[12.5px] text-muted"><Crown className="size-3.5 text-violet-3" aria-hidden="true" />Your place among all ZERLAY users · {PERIOD_LABEL[cur.period].toLowerCase()}</p>
          <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight">#{cur.rank.toLocaleString()}<span className="ml-2 text-base font-normal text-muted">of {cur.total.toLocaleString()}</span></p>
          <p className="mt-1.5 text-[13px] text-fg-2">
            {cur.xp === 0 ? "Finish a focus session to get on the board." : cur.rank === 1 ? "You’re in first place. Keep it up." : <>Top {cur.topPercent}% · <span className="tabular-nums">{cur.toNext?.toLocaleString()} XP</span> to move up a place</>}
          </p>
        </div>
        <ul className="grid flex-1 basis-72 grid-cols-3 gap-2" aria-label="Your place by period">
          {standings.map((s) => (
            <li key={s.period} className={`rounded-xl border px-3 py-2.5 ${s.period === cur.period ? "border-violet/40 bg-violet/[0.07]" : "border-line"}`}>
              <p className="text-[11.5px] text-muted">{PERIOD_LABEL[s.period]}</p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums">#{s.rank.toLocaleString()}</p>
              <p className="text-[11.5px] tabular-nums text-muted">{s.xp.toLocaleString()} XP</p>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function Board({ rows, empty }: { rows: Row[]; empty: string }) {
  if (!rows.length) return <EmptyState icon={<Medal className="size-5" />} title="No rankings yet" body={empty} />;
  const podium = rows.slice(0, 3);
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-3 items-end gap-3" aria-label="Top three">
        {[podium[1], podium[0], podium[2]].map((r, i) => r ? (
          <li key={r.id} className={`flex flex-col items-center rounded-2xl border p-4 text-center ${r.me ? "border-violet/50 bg-violet/[0.07]" : "border-line bg-ink-900"} ${i === 1 ? "pb-6" : ""}`}>
            <span className={`mb-2 grid size-7 place-items-center rounded-full text-[12px] font-bold ${r.rank === 1 ? "bg-yellow-400 text-on-accent" : r.rank === 2 ? "bg-slate-300 text-on-accent" : "bg-orange-400 text-on-accent"}`}>{r.rank}</span>
            <UserAvatar name={r.display_name} avatar={r.avatar ?? undefined} frame={r.frame ?? undefined} size={i === 1 ? 64 : 52} />
            <Link href={`/u/${r.username}`} className="mt-2 line-clamp-2 max-w-full break-words text-center text-[13.5px] font-medium hover:underline">{r.display_name}</Link>
            <span className="text-[12px] text-muted tabular-nums">{r.xp.toLocaleString()} XP</span>
          </li>
        ) : <li key={i} />)}
      </ol>
      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line" aria-label="Rankings">
        {rows.map((r) => (
          <li key={r.id} className={`flex items-center gap-3 px-4 py-2.5 ${r.me ? "bg-violet/[0.07]" : ""}`}>
            {rows.filter((o) => o.rank === r.rank).length > 1 ? <span className="w-8 text-right font-mono text-[13px] text-muted tabular-nums" title={`Tied for place ${r.rank}: same XP`}><span aria-hidden="true">=</span>{r.rank}<span className="sr-only"> (tied)</span></span> : <span className="w-8 text-right font-mono text-[13px] text-muted tabular-nums">{r.rank}</span>}
            <UserAvatar name={r.display_name} avatar={r.avatar ?? undefined} frame={r.frame ?? undefined} size={30} />
            <Link href={`/u/${r.username}`} className="min-w-0 flex-1 truncate text-[14px] hover:underline">{r.display_name} <span className="text-muted">@{r.username}</span>{r.me ? <span className="ml-1.5 rounded-full bg-violet/15 px-1.5 py-0.5 text-[10.5px] font-medium text-violet-3">You</span> : null}</Link>
            <span className="text-[13.5px] font-medium tabular-nums">{r.xp.toLocaleString()} XP</span>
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
    run(() => createCompetition({ name: String(f.get("name")), startsOn: String(f.get("start")), endsOn: String(f.get("end")), invite: f.getAll("invite").map(String) }), "Competition created. Invites sent.", () => setCreating(false));
  }

  return (
    <>
      <PageHeader title="ZERLAY League" subtitle="Compete on real effort. Rankings use XP earned in the period. Purchases and subscriptions never count." />
      <ScrollRow className="mb-5" role="tablist" label="League sections">
        {[["rankings", "Leaderboard", Medal], ["friends", "Friends", Users], ["competitions", "Competitions", Swords]].map(([id, label, I]) => {
          const Icon = I as typeof Medal;
          return (
            <button key={id as string} role="tab" aria-selected={p.tab === id} type="button" onClick={() => nav({ tab: id as string })}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] sm:px-4 ${p.tab === id ? "border-violet/40 bg-violet/12 text-fg" : "border-line text-muted hover:text-fg"}`}>
              <Icon className="size-3.5 max-[400px]:hidden" />{label as string}{id === "friends" && p.incoming.length ? <span className="rounded-full bg-z-pink px-1.5 text-[10px] font-bold text-white">{p.incoming.length}</span> : null}
            </button>
          );
        })}
      </ScrollRow>

      {p.tab === "rankings" ? (
        <>
          <YourPlace standings={p.myStanding} period={p.period} />
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="flex rounded-xl border border-line p-1" role="group" aria-label="Scope">
              {[["global", "Global"], ["friends", "Friends"]].map(([v, l]) => <button key={v} type="button" aria-pressed={p.scope === v} onClick={() => nav({ scope: v })} className={`rounded-lg px-3 py-1 text-[13px] ${p.scope === v ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>{l}</button>)}
            </div>
            <div className="flex rounded-xl border border-line p-1" role="group" aria-label="Period">
              {[["week", "This week"], ["month", "This month"], ["all", "All time"]].map(([v, l]) => <button key={v} type="button" aria-pressed={p.period === v} onClick={() => nav({ period: v })} className={`rounded-lg px-3 py-1 text-[13px] ${p.period === v ? "bg-fg/[0.08] text-fg" : "text-muted"}`}>{l}</button>)}
            </div>
          </div>
          {!p.isPublic && p.scope === "global" ? <p className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] text-muted"><EyeOff className="size-3.5" />Your profile is private, so only you can see your position on the global board.</p> : null}
          <Board rows={p.board} empty={p.scope === "friends" ? "Add friends to compare progress." : "Complete tasks this period to appear here."} />
        </>
      ) : null}

      {p.tab === "friends" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5" aria-labelledby="find">
            <CardHeader id="find" title="Find people" subtitle="Search public profiles by username or name." />
            <form onSubmit={search} className="flex gap-2">
              <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Username" aria-label="Search users" className="pl-9" /></div>
              <Button type="submit" variant="secondary" loading={pending}>Search</Button>
            </form>
            {results ? (
              <ul className="mt-3 space-y-2">
                {results.length === 0 ? <li className="text-[13px] text-muted">No public profiles found.</li> : results.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                    <UserAvatar name={r.display_name} size={30} />
                    <Link href={`/u/${r.username}`} className="min-w-0 flex-1 truncate text-[13.5px] hover:underline">{r.display_name} <span className="text-muted">@{r.username}</span></Link>
                    {r.relation === "friend" ? <Pill tone="green">Friends</Pill> : r.relation === "sent" ? <Pill tone="neutral">Requested</Pill> : (
                      <Button size="sm" onClick={() => run(() => sendFriendRequest(r.id), r.relation === "received" ? "You’re now friends" : "Request sent", () => setResults((x) => x?.map((y) => y.id === r.id ? { ...y, relation: "sent" } : y) ?? null))}><UserPlus className="size-3.5" />{r.relation === "received" ? "Accept" : "Add"}</Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
          <Card className="p-5" aria-labelledby="reqs">
            <CardHeader id="reqs" title="Requests" />
            {p.incoming.length === 0 && p.outgoing.length === 0 ? <p className="text-[13px] text-muted">No pending requests.</p> : null}
            <ul className="space-y-2">
              {p.incoming.map((r) => (
                <li key={r.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                  <UserAvatar name={r.display_name} size={30} /><span className="min-w-0 flex-1 truncate text-[13.5px]">{r.display_name} <span className="text-muted">@{r.username}</span></span>
                  <Button size="sm" onClick={() => run(() => respondFriendRequest(r.fid, true), "Friend added")} aria-label={`Accept ${r.display_name}`}><Check className="size-3.5" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => run(() => respondFriendRequest(r.fid, false))} aria-label={`Decline ${r.display_name}`}><X className="size-3.5" /></Button>
                </li>
              ))}
              {p.outgoing.map((r) => (
                <li key={r.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-[13.5px] text-muted">
                  <UserAvatar name={r.display_name} size={30} /><span className="flex-1 truncate">{r.display_name} · waiting</span>
                  <Button size="sm" variant="ghost" onClick={() => run(() => removeFriend(r.fid))}>Cancel</Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5 lg:col-span-2" aria-labelledby="fl">
            <CardHeader id="fl" title={`Friends (${p.friends.length})`} />
            {p.friends.length === 0 ? <p className="text-[13px] text-muted">Productivity is easier together. Search for friends above.</p> : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {p.friends.map((f) => (
                  <li key={f.fid} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                    <UserAvatar name={f.display_name} size={30} />
                    <Link href={`/u/${f.username}`} className="min-w-0 flex-1 truncate text-[13.5px] hover:underline">{f.display_name} <span className="text-muted">@{f.username}</span></Link>
                    <Button size="sm" variant="ghost" onClick={() => run(() => removeFriend(f.fid), "Friend removed")}>Remove</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {p.tab === "competitions" ? (
        <>
          <div className="mb-4 flex justify-end"><Button onClick={() => setCreating(true)} disabled={!p.friends.length} title={p.friends.length ? undefined : "Add friends first"}><Plus className="size-4" />New competition</Button></div>
          {p.competitions.length === 0 ? (
            <EmptyState icon={<Swords className="size-5" />} title="No competitions yet" body="Create a private competition with friends for a week or a month. Rankings use XP earned during the competition." />
          ) : (
            <div className="space-y-4">
              {p.competitions.map((c) => (
                <Card key={c.id} className="p-5">
                  <CardHeader title={c.name} subtitle={`${c.starts_on} → ${c.ends_on} · created by ${c.owner}`}
                    action={c.my_status === "invited" ? (
                      <span className="flex gap-2"><Button size="sm" onClick={() => run(() => respondCompetition(c.id, true), "Joined")}>Join</Button><Button size="sm" variant="ghost" onClick={() => run(() => respondCompetition(c.id, false))}>Decline</Button></span>
                    ) : c.ends_on < p.today ? <Pill tone="neutral"><Crown className="size-3" />Finished</Pill> : <Pill tone="green">Live</Pill>} />
                  {c.my_status === "joined" ? <Board rows={p.standings[c.id] ?? []} empty="No XP earned in this competition yet." /> : <p className="text-[13px] text-muted">Join to see the standings.</p>}
                </Card>
              ))}
            </div>
          )}
          <Modal open={creating} onClose={() => setCreating(false)} title="New competition">
            <form onSubmit={newComp} className="space-y-4">
              <Field label="Name" htmlFor="c-name"><Input id="c-name" name="name" required maxLength={60} placeholder="Exam week sprint" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts" htmlFor="c-start"><Input id="c-start" name="start" type="date" required defaultValue={p.today} /></Field>
                <Field label="Ends" htmlFor="c-end"><Input id="c-end" name="end" type="date" required /></Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-fg-2">Invite friends</legend>
                <ul className="max-h-48 space-y-1 overflow-y-auto">
                  {p.friends.map((f) => (
                    <li key={f.id}><label className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13.5px] hover:bg-fg/[0.04]"><input type="checkbox" name="invite" value={f.id} className="accent-violet" />{f.display_name} <span className="text-muted">@{f.username}</span></label></li>
                  ))}
                </ul>
              </fieldset>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button><Button type="submit" loading={pending}>Create</Button></div>
            </form>
          </Modal>
        </>
      ) : null}
    </>
  );
}
