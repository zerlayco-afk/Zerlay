"use server";

import { sql } from "@/lib/server/db";
import { ActionError, actionUser } from "@/lib/server/auth";
import { googleLinkFor } from "@/lib/server/google";
import { act, type ActionResult } from "./result";

/** Disconnects Google sign-in. Only allowed when the account has a password, so the owner can't lock themselves out. */
export async function unlinkGoogle(): Promise<ActionResult<null>> {
  return act(async () => {
    const u = await actionUser();
    const link = await googleLinkFor(u.id);
    if (!link.email) throw new ActionError("Google sign-in isn’t connected.");
    if (!link.hasPassword) throw new ActionError("Set a password first so you can still sign in.");
    await sql`delete from user_identities where user_id = ${u.id} and provider = 'google'`;
    return null;
  });
}
