import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { SignupForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create your account", description: "Create a free ZERLAY account." };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const current = await getUser();
  if (current && !current.is_demo) redirect("/app");
  return (
    <AuthCard title="Start with zero delay" subtitle="Free forever plan. No card needed." footer={<>Already have an account? <Link href="/login" className="font-medium text-violet-3 hover:underline">Sign in</Link><span className="mx-1.5 text-subtle">·</span><Link href="/demo" className="font-medium text-violet-3 hover:underline">Try the demo</Link></>}>
      <GoogleSignIn mode="signup" error={error} />
      <SignupForm />
    </AuthCard>
  );
}
