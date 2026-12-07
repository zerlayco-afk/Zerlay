import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { LoginForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const current = await getUser();
  if (current && !current.is_demo) redirect("/app");
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to pick up where you left off." footer={<>New to ZERLAY? <Link href="/signup" className="font-medium text-violet-3 hover:underline">Create a free account</Link><span className="mx-1.5 text-subtle">·</span><Link href="/demo" className="font-medium text-violet-3 hover:underline">Try the demo</Link></>}>
      <GoogleSignIn mode="login" error={error} />
      <LoginForm />
    </AuthCard>
  );
}
