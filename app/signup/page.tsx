import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { AuthCard } from "@/components/auth/AuthCard";
import { SignupForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create your account", description: "Create a free ZERLAY account." };

export default async function SignupPage() {
  if (await getUser()) redirect("/app");
  return (
    <AuthCard title="Start with zero delay" subtitle="Free forever plan. No card needed." footer={<>Already have an account? <Link href="/login" className="font-medium text-violet-3 hover:underline">Sign in</Link></>}>
      <SignupForm />
    </AuthCard>
  );
}
