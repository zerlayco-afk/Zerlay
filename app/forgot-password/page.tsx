import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotForm } from "@/components/auth/AuthForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPage() {
  return (
    <AuthCard title="Reset your password" subtitle="We’ll email you a link to choose a new one." footer={<Link href="/login" className="text-violet-3 hover:underline">Back to sign in</Link>}>
      <ForgotForm />
    </AuthCard>
  );
}
