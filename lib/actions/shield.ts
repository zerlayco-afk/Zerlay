"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import { actionUser } from "@/lib/server/auth";
import { createPairCode, getShieldList, listShieldDevices } from "@/lib/server/shield";
import { cleanDomains, SHIELD_MAX_DOMAINS } from "@/lib/shield";
import { act } from "./result";

const Save = z.object({ enabled: z.boolean(), domains: z.array(z.string().max(300)).max(200) });

/** Saves the user's site list. Invalid entries are dropped, duplicates merged, capped at 50. */
export async function saveShieldList(input: z.input<typeof Save>) {
  return act(async () => {
    const u = await actionUser();
    const d = Save.parse(input);
    const domains = cleanDomains(d.domains);
    await sql`insert into shield_lists (user_id, enabled, domains, updated_at) values (${u.id}, ${d.enabled}, ${domains}, now())
      on conflict (user_id) do update set enabled = excluded.enabled, domains = excluded.domains, updated_at = now()`;
    revalidatePath("/app/focus");
    return { enabled: d.enabled, domains, max: SHIELD_MAX_DOMAINS };
  });
}

export async function getShield() {
  return act(async () => {
    const u = await actionUser();
    const [list, devices] = await Promise.all([getShieldList(u.id), listShieldDevices(u.id)]);
    return { list, devices };
  });
}

/** A one-time code for connecting the browser extension (valid 10 minutes). */
export async function newShieldPairCode() {
  return act(async () => createPairCode((await actionUser()).id));
}

export async function revokeShieldDevice(id: string) {
  return act(async () => {
    const u = await actionUser();
    await sql`update shield_devices set revoked_at = now() where id = ${z.uuid().parse(id)} and user_id = ${u.id} and revoked_at is null`;
    revalidatePath("/app/focus");
    return listShieldDevices(u.id);
  });
}

export async function shieldDevices() {
  return act(async () => listShieldDevices((await actionUser()).id));
}
