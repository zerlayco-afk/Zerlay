import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { DemoStart } from "@/components/demo/DemoStart";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Live demo", description: "Try ZERLAY instantly: a real account with a week of sample progress. No sign-up needed." };

const POINTS = [
  "Run a real focus timer and earn XP",
  "Plan your day with the AI coach",
  "See your place on the leaderboard",
  "Spend XP on rewards, Streak Freezes and Focus Bets",
];

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthCard title="Try ZERLAY now" subtitle="A real account with a week of sample progress. No sign-up, nothing to install."
      footer={<>Want to keep your progress? <Link href="/signup" className="font-medium text-violet-3 hover:underline">Create a free account</Link></>}>
      {error ? <div className="mb-4"><Alert tone="warning">{error === "limit" ? "You’ve opened several demos in the last hour. Please try again a little later." : "The demo is busy right now. Please try again in a few minutes."}</Alert></div> : null}
      <ul className="mb-6 space-y-2.5 text-[14px] text-fg-2">
        {POINTS.map((p) => <li key={p} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-z-green" aria-hidden="true" />{p}</li>)}
      </ul>
      <DemoStart />
      <p className="mt-4 text-center text-[12.5px] text-muted">Demo accounts are deleted after 24 hours.</p>
      <p className="mt-1.5 text-center text-[12.5px]"><Link href="/demo/tour" className="whitespace-nowrap text-fg-2 underline underline-offset-2 hover:text-fg">Or take a quick tour without an account</Link></p>
    </AuthCard>
  );
}
