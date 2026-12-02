import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage() {
  if (await getUser()) redirect("/app");
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to pick up where you left off." footer={<>New to ZERLAY? <Link href="/signup" className="font-medium text-violet-3 hover:underline">Create a free account</Link></>}>
      <LoginForm />
    </AuthCard>
  );
}
