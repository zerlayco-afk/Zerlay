"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sandboxComplete } from "@/lib/actions/payments";

export function SandboxPay({ orderId }: { orderId: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const go = (outcome: "success" | "failed") => start(async () => {
    const r = await sandboxComplete(orderId, outcome);
    if (!r.ok) { setErr(r.error); return; }
    router.push(`/app/billing?order=${orderId}`);
  });
  return (
    <div className="mt-5 space-y-2">
      {err ? <p role="alert" className="text-[13px] text-z-pink">{err}</p> : null}
      <button type="button" disabled={pending} onClick={() => go("success")} className="h-11 w-full rounded-xl bg-gradient-to-b from-violet-2 to-violet-deep text-[14px] font-medium text-white disabled:opacity-60">Simulate successful payment</button>
      <button type="button" disabled={pending} onClick={() => go("failed")} className="h-11 w-full rounded-xl border border-line-strong text-[14px] text-fg-2 disabled:opacity-60">Simulate declined card</button>
      <a href="/pricing?checkout=canceled" className="block pt-1 text-center text-[13px] text-muted hover:text-fg">Cancel and go back</a>
    </div>
  );
}
