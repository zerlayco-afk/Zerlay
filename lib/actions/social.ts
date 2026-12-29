"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { notify } from "@/lib/server/notify";
import { rateLimit } from "@/lib/server/rate-limit";
import { act } from "./result";

export async function searchUsers(q: string) {
  return act(async () => {
    const u = await actionUser();
    const term = z.string().trim().min(2, "Type at least 2 characters.").max(40).parse(q).replace(/[%_]/g, "");
    return sql<{ id: string; username: string; display_name: string; relation: string | null }[]>`
      select x.id, x.username::text as username, x.display_name,
        (select case when f.status = 'accepted' then 'friend' when f.requester_id = ${u.id} then 'sent' else 'received' end
         from friendships f where least(f.requester_id, f.addressee_id) = least(x.id, ${u.id}::uuid) and greatest(f.requester_id, f.addressee_id) = greatest(x.id, ${u.id}::uuid) and f.status <> 'declined') as relation
      from users x
      where x.id <> ${u.id} and x.is_public and not x.is_demo and not x.is_guest and x.disabled_at is null
        and (x.username ilike ${term + "%"} or x.display_name ilike ${"%" + term + "%"})
      order by x.username limit 10`;
  });
}

export async function sendFriendRequest(userId: string) {
  return act(async () => {
    const u = await actionUser();
    const target = z.uuid().parse(userId);
    if (target === u.id) throw new ActionError("You can’t add yourself.");
    if (!(await rateLimit(`friendreq:${u.id}`, 30, 3600))) throw new ActionError("You’ve sent a lot of requests. Try again later.");
    const [t] = await sql<{ is_public: boolean; display_name: string }[]>`select is_public, display_name from users where id = ${target} and disabled_at is null`;
    if (!t || !t.is_public) throw new ActionError("This user can’t be found.");
    const [existing] = await sql<{ id: string; status: string; requester_id: string }[]>`
      select id::text as id, status, requester_id from friendships where least(requester_id, addressee_id) = least(${u.id}::uuid, ${target}::uuid) and greatest(requester_id, addressee_id) = greatest(${u.id}::uuid, ${target}::uuid)`;
    if (existing?.status === "accepted") throw new ActionError("You’re already friends.");
    if (existing?.status === "pending" && existing.requester_id === u.id) throw new ActionError("Request already sent.");
    if (existing?.status === "pending") {
      await sql`update friendships set status = 'accepted', responded_at = now() where id = ${Number(existing.id)}`;
    } else if (existing) {
      await sql`update friendships set requester_id = ${u.id}, addressee_id = ${target}, status = 'pending', created_at = now(), responded_at = null where id = ${Number(existing.id)}`;
    } else {
      await sql`insert into friendships (requester_id, addressee_id) values (${u.id}, ${target})`;
    }
    await notify(sql, target, { type: "friend", title: `${u.display_name} sent you a friend request`, link: "/app/leaderboard?tab=friends", dedupeKey: `fr:${u.id}:${new Date().toISOString().slice(0, 10)}` });
    revalidatePath("/app/leaderboard");
    return null;
  });
}

export async function respondFriendRequest(id: string, accept: boolean) {
  return act(async () => {
    const u = await actionUser();
    const [f] = await sql<{ requester_id: string }[]>`
      update friendships set status = ${accept ? "accepted" : "declined"}, responded_at = now()
      where id = ${z.coerce.number().int().parse(id)} and addressee_id = ${u.id} and status = 'pending' returning requester_id`;
    if (!f) throw new ActionError("Request not found.");
    if (accept) await notify(sql, f.requester_id, { type: "friend", title: `${u.display_name} accepted your friend request`, link: "/app/leaderboard?tab=friends" });
    revalidatePath("/app/leaderboard");
    return null;
  });
}

export async function removeFriend(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`delete from friendships where id = ${z.coerce.number().int().parse(id)} and (requester_id = ${u.id} or addressee_id = ${u.id})`;
    revalidatePath("/app/leaderboard");
    return null;
  });
}

const CompetitionInput = z.object({
  name: z.string().trim().min(2, "Name the competition.").max(60),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  invite: z.array(z.uuid()).min(1, "Invite at least one friend.").max(30),
});

export async function createCompetition(input: z.input<typeof CompetitionInput>) {
  return act(async () => {
    const u = await actionUser();
    const d = CompetitionInput.parse(input);
    if (d.endsOn < d.startsOn) throw new ActionError("The end date must be after the start date.");
    const days = (new Date(d.endsOn).getTime() - new Date(d.startsOn).getTime()) / 86400000;
    if (days > 92) throw new ActionError("Competitions can last up to 3 months.");
    const friends = await sql<{ id: string }[]>`
      select case when requester_id = ${u.id} then addressee_id else requester_id end as id from friendships
      where status = 'accepted' and (requester_id = ${u.id} or addressee_id = ${u.id})`;
    const allowed = new Set(friends.map((f) => f.id));
    const invite = d.invite.filter((i) => allowed.has(i));
    if (!invite.length) throw new ActionError("You can only invite friends.");
    const id = await sql.begin(async (tx) => {
      const [c] = await tx<{ id: string }[]>`insert into competitions (owner_id, name, starts_on, ends_on) values (${u.id}, ${d.name}, ${d.startsOn}, ${d.endsOn}) returning id`;
      await tx`insert into competition_members (competition_id, user_id, status, joined_at) values (${c.id}, ${u.id}, 'joined', now())`;
      for (const f of invite) {
        await tx`insert into competition_members (competition_id, user_id) values (${c.id}, ${f}) on conflict do nothing`;
        await notify(tx, f, { type: "friend", title: `${u.display_name} invited you to “${d.name}”`, link: "/app/leaderboard?tab=competitions", dedupeKey: `comp:${c.id}` });
      }
      return c.id;
    });
    revalidatePath("/app/leaderboard");
    return { id };
  });
}

export async function respondCompetition(id: string, join: boolean) {
  return act(async () => {
    const u = await actionUser();
    const res = await sql`update competition_members set status = ${join ? "joined" : "declined"}, joined_at = ${join ? sql`now()` : null}
                          where competition_id = ${z.uuid().parse(id)} and user_id = ${u.id}`;
    if (!res.count) throw new ActionError("Invitation not found.");
    revalidatePath("/app/leaderboard");
    return null;
  });
}

export async function reportUser(userId: string, reason: string) {
  return act(async () => {
    const u = await actionUser();
    const target = z.uuid().parse(userId);
    const r = z.string().trim().min(3, "Tell us briefly what’s wrong.").max(500).parse(reason);
    if (!(await rateLimit(`report:${u.id}`, 10, 86400))) throw new ActionError("You’ve sent several reports today. Our team will review them.");
    await sql`insert into reports (reporter_id, target_user, reason) values (${u.id}, ${target}, ${r})`;
    return null;
  });
}
