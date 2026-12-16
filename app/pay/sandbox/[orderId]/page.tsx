import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { getShell } from "@/lib/server/queries";
import { sql } from "@/lib/server/db";
import { sandbox } from "@/lib/server/payments/sandbox";
import { Logo } from "@/components/ui/Logo";
import { SandboxPay } from "@/components/billing/SandboxPay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

/** Stands in for a bank's hosted payment page while the app is in test mode. */
export default async function SandboxPayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const user = await requireUser();
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !sandbox.configured()) notFound();
  const [o] = await sql<{ id: string; tier: string; billing_interval: string; amount_minor: number; currency: string; status: string }[]>`
    select id::text as id, tier, billing_interval, amount_minor, currency, status from payment_orders where id = ${orderId} and user_id = ${user.id} and provider = 'sandbox'`;
  if (!o) notFound();
  const eq = (await getShell(user)).equipped;
  const amount = new Intl.NumberFormat("en", { style: "currency", currency: o.currency }).format(o.amount_minor / 100);
  return (
    <main id="main" className="zapp grid min-h-dvh place-items-center px-4 py-10" data-theme="dark" data-accent={eq.accent?.preview.accent as string | undefined}>
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Logo homePage={false} /></div>
        <div className="rounded-3xl border border-z-orange/40 bg-ink-900 p-6 shadow-2xl">
          <p className="flex items-center gap-2 rounded-xl bg-z-orange/12 px-3 py-2 text-[13px] font-semibold text-z-orange"><FlaskConical className="size-4" />TEST MODE · No real money moves</p>
          <h1 className="mt-5 text-xl font-semibold">Simulated payment page</h1>
          <p className="mt-1 text-[13.5px] text-muted">In production, this step happens on the bank’s secure page (Epoint or PASHA Bank). Card details are entered there and never reach ZERLAY.</p>
          <dl className="mt-5 space-y-2 rounded-2xl border border-line p-4 text-[14px]">
            <div className="flex justify-between"><dt className="text-muted">Plan</dt><dd><span className="capitalize">{o.tier}</span> · {o.billing_interval === "half_year" ? "6 months" : `1 ${o.billing_interval}`}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Amount</dt><dd className="font-semibold tabular-nums">{amount}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Order</dt><dd className="font-mono text-[12px]">{o.id.slice(0, 8)}</dd></div>
          </dl>
          {o.status === "pending" ? <SandboxPay orderId={o.id} /> : <p className="mt-5 text-[14px]">This order is {o.status}. <a href="/app/billing" className="text-violet-3 underline underline-offset-2">Back to your subscription</a></p>}
        </div>
      </div>
    </main>
  );
}
