import type { Metadata } from "next";
import Link from "next/link";
import { consumeAuthToken } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify email", robots: { index: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const userId = token ? await consumeAuthToken(token, "verify_email") : null;
  if (userId) await sql`update users set email_verified_at = coalesce(email_verified_at, now()) where id = ${userId}`;
  return (
    <AuthCard title={userId ? "Email verified" : "Link not valid"}>
      {userId ? <Alert tone="success">Thanks! Your email address is confirmed.</Alert> : <Alert tone="error">This verification link is invalid, already used or expired. You can request a new one in Settings.</Alert>}
      <Link href="/app" className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-gradient-to-b from-violet-2 to-violet-deep text-sm font-medium text-white">Go to ZERLAY</Link>
    </AuthCard>
  );
}
