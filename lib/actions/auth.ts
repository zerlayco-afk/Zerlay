"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/server/db";
import {
  ActionError, actionUser, clientIp, getUser, consumeAuthToken, createAuthToken, createSession, destroySession, hashPassword, verifyPassword,
} from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { appUrl, sendEmail, showDevLinks } from "@/lib/server/email";
import { isValidTimezone } from "@/lib/server/time";
import { act, type ActionResult } from "./result";
import { cookies } from "next/headers";
import { LOCALES, LOCALE_COOKIE } from "@/lib/i18n/locale";
import { visitorLocale } from "@/lib/server/locale";

/** Remembers the account's language on this device, so signed-out pages use it too. */
async function rememberLocale(locale: string) {
  if ((LOCALES as readonly string[]).includes(locale)) (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}

const password = z.string().min(8, "Use at least 8 characters for your password.").max(200, "That password is too long.");
const email = z.email("Enter a valid email address.").max(254).transform((s) => s.trim().toLowerCase());
const username = z.string().trim().regex(/^[a-zA-Z0-9_]{3,24}$/, "Usernames use 3–24 letters, numbers or underscores.");

const SignupInput = z.object({
  displayName: z.string().trim().min(1, "Enter your name.").max(40),
  username,
  email,
  password,
  timezone: z.string().optional(),
  accountType: z.enum(["student", "teacher", "personal"]).default("personal"),
});

async function sendVerification(userId: string, to: string) {
  const token = await createAuthToken(userId, "verify_email", 48);
  const link = appUrl(`/verify-email?token=${token}`);
  const { sent } = await sendEmail(to, "Verify your ZERLAY email", `Welcome to ZERLAY!\n\nConfirm your email address:\n${link}\n\nThis link expires in 48 hours.`);
  return { sent, devLink: !sent && showDevLinks() ? link : null };
}

export async function signup(input: z.input<typeof SignupInput>): Promise<ActionResult<{ devLink: string | null }>> {
  const res = await act(async () => {
    const data = SignupInput.parse(input);
    if (!(await rateLimit(`signup:${await clientIp()}`, 10, 3600))) throw new ActionError("Too many sign-ups from this network. Please try again later.");
    const tz = data.timezone && isValidTimezone(data.timezone) ? data.timezone : "UTC";
    const admins = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const hash = await hashPassword(data.password);
    const locale = await visitorLocale();
    let userId: string;
    // A guest who signs up keeps everything: their guest row becomes the real account.
    const current = await getUser();
    const guestId = current?.is_guest ? current.id : null;
    try {
      userId = guestId ? await sql.begin(async (tx) => {
        const [u] = await tx<{ id: string }[]>`
          update users set email = ${data.email}, password_hash = ${hash}, username = ${data.username}, display_name = ${data.displayName},
            timezone = ${tz}, role = ${admins.includes(data.email) ? "admin" : "user"}, locale = ${locale}, account_type = ${data.accountType},
            is_guest = false, guest_expires_at = null, is_public = true, created_at = now()
          where id = ${guestId} and is_guest returning id`;
        if (!u) throw new ActionError("Your guest session has ended. Please try again.");
        // Sign out the guest's other sessions; a fresh one is created below.
        await tx`delete from sessions where user_id = ${u.id}`;
        return u.id;
      }) : await sql.begin(async (tx) => {
        const [u] = await tx<{ id: string }[]>`
          insert into users (email, password_hash, username, display_name, timezone, role, locale, account_type)
          values (${data.email}, ${hash}, ${data.username}, ${data.displayName}, ${tz}, ${admins.includes(data.email) ? "admin" : "user"}, ${locale}, ${data.accountType})
          returning id`;
        await tx`insert into subscriptions (user_id) values (${u.id})`;
        return u.id;
      });
    } catch (e) {
      const c = (e as { constraint_name?: string }).constraint_name ?? "";
      if (c.includes("email")) throw new ActionError("An account with this email already exists. Try signing in.");
      if (c.includes("username")) throw new ActionError("That username is taken. Try another one.");
      throw e;
    }
    await createSession(userId);
    const { devLink } = await sendVerification(userId, data.email);
    return { devLink };
  });
  return res;
}

const LoginInput = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });

export async function login(input: z.input<typeof LoginInput>): Promise<ActionResult<null>> {
  const res = await act(async () => {
    const data = LoginInput.parse(input);
    const ip = await clientIp();
    if (!(await rateLimit(`login:${ip}:${data.email}`, 8, 900)) || !(await rateLimit(`login-ip:${ip}`, 40, 900))) {
      throw new ActionError("Too many sign-in attempts. Please wait 15 minutes and try again.");
    }
    const [u] = await sql<{ id: string; password_hash: string; disabled_at: Date | null; locale: string }[]>`select id, password_hash, disabled_at, locale from users where email = ${data.email}`;
    // same message for unknown email and wrong password
    if (!u || !(await verifyPassword(data.password, u.password_hash))) throw new ActionError("That email and password don’t match.");
    if (u.disabled_at) throw new ActionError("This account has been disabled. Contact support if you think this is a mistake.");
    await createSession(u.id);
    await rememberLocale(u.locale);
    return null;
  });
  if (res.ok) redirect("/app");
  return res;
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function requestPasswordReset(input: { email: string }): Promise<ActionResult<{ devLink: string | null }>> {
  return act(async () => {
    const addr = email.parse(input.email);
    if (!(await rateLimit(`reset:${await clientIp()}`, 5, 3600))) throw new ActionError("Too many requests. Please try again later.");
    const [u] = await sql<{ id: string }[]>`select id from users where email = ${addr} and disabled_at is null`;
    let devLink: string | null = null;
    if (u) {
      const token = await createAuthToken(u.id, "reset_password", 1);
      const link = appUrl(`/reset-password?token=${token}`);
      const { sent } = await sendEmail(addr, "Reset your ZERLAY password", `Someone asked to reset your ZERLAY password.\n\nChoose a new password:\n${link}\n\nThis link expires in 1 hour. If this wasn't you, ignore this email.`);
      if (!sent && showDevLinks()) devLink = link;
    }
    // Same response whether or not the account exists.
    return { devLink };
  });
}

export async function resetPassword(input: { token: string; password: string }): Promise<ActionResult<null>> {
  const res = await act(async () => {
    const pw = password.parse(input.password);
    const userId = await consumeAuthToken(String(input.token || ""), "reset_password");
    if (!userId) throw new ActionError("This reset link is invalid or has expired. Request a new one.");
    await sql`update users set password_hash = ${await hashPassword(pw)} where id = ${userId}`;
    await sql`delete from sessions where user_id = ${userId}`; // sign out everywhere
    await createSession(userId);
    return null;
  });
  if (res.ok) redirect("/app");
  return res;
}

export async function resendVerification(): Promise<ActionResult<{ sent: boolean; devLink: string | null }>> {
  return act(async () => {
    const u = await actionUser();
    if (u.email_verified_at) throw new ActionError("Your email is already verified.");
    if (!(await rateLimit(`verify:${u.id}`, 3, 3600))) throw new ActionError("We’ve sent a few already. Please check your inbox or try again in an hour.");
    return sendVerification(u.id, u.email);
  });
}

export async function changePassword(input: { current: string; next: string }): Promise<ActionResult<null>> {
  return act(async () => {
    const u = await actionUser();
    const pw = password.parse(input.next);
    const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${u.id}`;
    if (!(await verifyPassword(String(input.current || ""), row.password_hash))) throw new ActionError("Your current password isn’t correct.");
    await sql`update users set password_hash = ${await hashPassword(pw)} where id = ${u.id}`;
    await sql`delete from sessions where user_id = ${u.id}`;
    await createSession(u.id);
    return null;
  });
}

export async function signOutEverywhere(): Promise<void> {
  const u = await actionUser();
  await sql`delete from sessions where user_id = ${u.id}`;
  await destroySession();
  redirect("/login");
}
