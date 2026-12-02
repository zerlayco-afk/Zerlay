"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { Button, Modal } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { openBillingPortal, setCancelAtPeriodEnd } from "@/lib/actions/billing";

export function BillingActions({ canManage, cancelAtPeriodEnd, endDate }: { canManage: boolean; cancelAtPeriodEnd: boolean; endDate: string | null }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const { toast } = useFeedback();
  const router = useRouter();
  if (!canManage) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" loading={pending} onClick={() => start(async () => { const r = await openBillingPortal(); if (!r.ok) toast("error", r.error); else window.location.href = r.data.url; })}>
        <ExternalLink className="size-4" />Payment methods & invoices
      </Button>
      {cancelAtPeriodEnd ? (
        <Button loading={pending} onClick={() => start(async () => { const r = await setCancelAtPeriodEnd(false); if (!r.ok) toast("error", r.error); else { toast("success", "Your subscription will renew"); router.refresh(); } })}>Keep my subscription</Button>
      ) : (
        <Button variant="danger" onClick={() => setConfirm(true)}>Cancel subscription</Button>
      )}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Cancel your subscription?">
        <p className="text-[14px] text-muted">Your plan stays active{endDate ? ` until ${endDate}` : " until the end of the paid period"}, then you move to Free. You keep all XP, achievements and rewards.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)}>Keep plan</Button>
          <Button variant="danger" loading={pending} onClick={() => start(async () => { const r = await setCancelAtPeriodEnd(true); setConfirm(false); if (!r.ok) toast("error", r.error); else { toast("success", "Subscription will end at the period end"); router.refresh(); } })}>Cancel at period end</Button>
        </div>
      </Modal>
    </div>
  );
}
