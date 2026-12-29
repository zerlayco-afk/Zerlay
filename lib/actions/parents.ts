"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { ActionError, actionUser, noAccount } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { notify } from "@/lib/server/notify";
import { act } from "./result";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
const MAX_LINKS = 3, INVITE_DAYS = 7;
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const refresh = () => { revalidatePath("/app/settings"); revalidatePath("/app/parent"); revalidatePath("/app", "layout"); };

/** The student makes a one-time code for a parent (valid 7 days). Nothing is shared until the student approves. */
export async function createParentInvite() {
  return act(async () => {
    const u = await actionUser();
    if (noAccount(u)) throw new ActionError("Guest and demo accounts can’t invite a parent. Create a free account first.");
    return sql.begin(async (tx) => {
      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from parent_links where student_id = ${u.id} and (status in ('pending', 'active') or (status = 'invited' and expires_at > now()))`;
      if (n >= MAX_LINKS) throw new ActionError("You can have up to 3 parent links and invites. Remove one first.");
      for (let i = 0; i < 5; i++) {
        const code = newCode();
        const [row] = await tx<{ code: string }[]>`
          insert into parent_links (student_id, code, expires_at) values (${u.id}, ${code}, now() + make_interval(days => ${INVITE_DAYS}))
          on conflict (code) do nothing returning code`;
        if (row) { refresh(); return { code: row.code }; }
      }
      throw new ActionError("Couldn’t make a code. Try again.");
    });
  });
}

/** A parent enters the student's code. The link waits for the student's approval. */
export async function acceptParentCode(input: string) {
  return act(async () => {
    const u = await actionUser();
    if (noAccount(u)) throw new ActionError("Guest and demo accounts can’t link to a student. Create a free account first.");
    const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "The code has 8 letters and numbers.").parse(input.replace(/[\s-]/g, ""));
    if (!(await rateLimit(`parent-code:${u.id}`, 10, 3600))) throw new ActionError("Too many attempts. Try again in an hour.");
    const r = await sql.begin(async (tx) => {
      const [l] = await tx<{ id: string; student_id: string; expired: boolean; status: string }[]>`
        select id, student_id, expires_at <= now() as expired, status from parent_links where code = ${code} for update`;
      if (!l || l.status !== "invited") throw new ActionError("This code isn’t valid. Ask for a new one.");
      if (l.expired) throw new ActionError("This code has expired. Ask for a new one.");
      if (l.student_id === u.id) throw new ActionError("You can’t link to your own account.");
      const [dup] = await tx`select 1 from parent_links where student_id = ${l.student_id} and parent_id = ${u.id} and status in ('pending', 'active')`;
      if (dup) throw new ActionError("You’re already linked to this student, or waiting for approval.");
      await tx`update parent_links set parent_id = ${u.id}, status = 'pending', accepted_at = now() where id = ${l.id}`;
      if (u.account_type === "personal") await tx`update users set account_type = 'parent' where id = ${u.id}`;
      await notify(tx, l.student_id, { type: "family", title: "Parent link request", body: `${u.display_name} entered your parent code. Approve or decline in Settings.`, link: "/app/settings#parents", dedupeKey: `parent-req:${l.id}` });
      return { id: l.id };
    });
    refresh();
    return r;
  });
}

/** The student approves a parent who entered their code. */
export async function approveParent(linkId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = z.uuid().parse(linkId);
    await sql.begin(async (tx) => {
      const [l] = await tx<{ parent_id: string }[]>`
        update parent_links set status = 'active', approved_at = now() where id = ${id} and student_id = ${u.id} and status = 'pending' returning parent_id`;
      if (!l) throw new ActionError("This request is no longer waiting.");
      await notify(tx, l.parent_id, { type: "family", title: "Parent link approved", body: `${u.display_name} approved your link. You can see their study summary now.`, link: "/app/parent", dedupeKey: `parent-ok:${id}` });
    });
    refresh();
    return null;
  });
}

/** The student (any time) or the parent ends a link or cancels an invite. Access stops at once. */
export async function revokeParentLink(linkId: string) {
  return act(async () => {
    const u = await actionUser();
    const id = z.uuid().parse(linkId);
    await sql.begin(async (tx) => {
      const [l] = await tx<{ student_id: string; parent_id: string | null; status: string }[]>`
        update parent_links set status = 'revoked', revoked_at = now()
        where id = ${id} and (student_id = ${u.id} or parent_id = ${u.id}) and status in ('invited', 'pending', 'active')
        returning student_id, parent_id, status`;
      if (!l) throw new ActionError("Link not found.");
      const other = l.student_id === u.id ? l.parent_id : l.student_id;
      if (other) await notify(tx, other, { type: "family", title: "Parent link ended", body: `${u.display_name} ended the parent link.`, link: l.student_id === u.id ? "/app/parent" : "/app/settings#parents", dedupeKey: `parent-end:${id}` });
    });
    refresh();
    return null;
  });
}
