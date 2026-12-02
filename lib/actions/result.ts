import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { ActionError } from "@/lib/server/auth";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/** Wraps a server action: maps known errors to friendly messages and never leaks internals. */
export async function act<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e); // let Next.js redirects/notFound through
    if (e instanceof ActionError) return { ok: false, error: e.message };
    if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Please check the form and try again." };
    const code = (e as { code?: string }).code;
    if (code === "23505") return { ok: false, error: "That already exists." };
    console.error("[action]", e);
    return { ok: false, error: "Something went wrong on our side. Please try again." };
  }
}
