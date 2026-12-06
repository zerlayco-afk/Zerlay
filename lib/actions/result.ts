import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getLocale } from "next-intl/server";
import { ZodError } from "zod";
import { ActionError } from "@/lib/server/auth";
import { translateError } from "@/lib/i18n/errors";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

async function fail(message: string): Promise<{ ok: false; error: string }> {
  let locale = "en";
  try {
    locale = await getLocale();
  } catch {
    // no request locale available: keep English
  }
  return { ok: false, error: translateError(message, locale) };
}

/** Wraps a server action: maps known errors to friendly messages (in the user's language) and never leaks internals. */
export async function act<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e); // let Next.js redirects/notFound through
    if (e instanceof ActionError) return fail(e.message);
    if (e instanceof ZodError) return fail(e.issues[0]?.message ?? "Please check the form and try again.");
    const code = (e as { code?: string }).code;
    if (code === "23505") return fail("That already exists.");
    console.error("[action]", e);
    return fail("Something went wrong on our side. Please try again.");
  }
}
