import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/app/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Choose a new password" footer={<Link href="/login" className="text-violet-3 hover:underline">Back to sign in</Link>}>
      {token ? <ResetForm token={token} /> : <Alert tone="error">This link is missing its token. Request a new reset link.</Alert>}
    </AuthCard>
  );
}
