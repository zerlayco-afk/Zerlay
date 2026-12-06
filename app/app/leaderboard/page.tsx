import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { leaderboard, myStandings, type Period, type Scope } from "@/lib/server/social";
import { localDay } from "@/lib/server/time";
import { LeaderboardView } from "@/components/app/social/LeaderboardView";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("lb"))("title") };
}

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ tab?: string; scope?: string; period?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const tab = sp.tab === "friends" || sp.tab === "competitions" ? sp.tab : "rankings";
  const scope: Scope = sp.scope === "friends" ? "friends" : "global";
  const period: Period = sp.period === "month" || sp.period === "all" ? sp.period : "week";

  const [standing, board, friends, incoming, outgoing, comps] = await Promise.all([
    myStandings(user.id),
    tab === "rankings" ? leaderboard(user.id, scope, period) : Promise.resolve([]),
    sql<{ fid: string; id: string; username: string; display_name: string }[]>`
      select f.id::text as fid, u.id, u.username::text as username, u.display_name from friendships f
      join users u on u.id = case when f.requester_id = ${user.id} then f.addressee_id else f.requester_id end
      where f.status = 'accepted' and (f.requester_id = ${user.id} or f.addressee_id = ${user.id}) order by u.display_name`,
    sql<{ fid: string; id: string; username: string; display_name: string }[]>`
      select f.id::text as fid, u.id, u.username::text as username, u.display_name from friendships f join users u on u.id = f.requester_id
      where f.addressee_id = ${user.id} and f.status = 'pending' order by f.created_at desc`,
    sql<{ fid: string; id: string; username: string; display_name: string }[]>`
      select f.id::text as fid, u.id, u.username::text as username, u.display_name from friendships f join users u on u.id = f.addressee_id
      where f.requester_id = ${user.id} and f.status = 'pending' order by f.created_at desc`,
    sql<{ id: string; name: string; starts_on: string; ends_on: string; my_status: string; owner: string }[]>`
      select c.id, c.name, c.starts_on::text as starts_on, c.ends_on::text as ends_on, m.status as my_status, o.display_name as owner
      from competition_members m join competitions c on c.id = m.competition_id join users o on o.id = c.owner_id
      where m.user_id = ${user.id} and m.status <> 'declined' order by c.ends_on desc limit 20`,
  ]);

  const standings: Record<string, Awaited<ReturnType<typeof leaderboard>>> = {};
  if (tab === "competitions") {
    for (const c of comps.filter((c) => c.my_status === "joined")) {
      const members = await sql<{ user_id: string }[]>`select user_id from competition_members where competition_id = ${c.id} and status = 'joined'`;
      standings[c.id] = await leaderboard(user.id, "friends", "all", { from: c.starts_on, to: c.ends_on }, members.map((m) => m.user_id));
    }
  }

  return (
    <LeaderboardView tab={tab} scope={scope} period={period} board={board} friends={friends} incoming={incoming} outgoing={outgoing}
      competitions={comps} standings={standings} myStanding={standing} today={localDay(user.timezone)} isPublic={user.is_public} />
  );
}
