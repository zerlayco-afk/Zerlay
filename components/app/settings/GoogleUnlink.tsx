"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/app/ui";
import { unlinkGoogle } from "@/lib/actions/google";

export function GoogleUnlink({ label, doneText }: { label: string; doneText: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const router = useRouter();
  return (
    <div className="space-y-3">
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => {
        const r = await unlinkGoogle();
        setMsg(r.ok ? { tone: "success", text: doneText } : { tone: "error", text: r.error });
        if (r.ok) router.refresh();
      })}>{label}</Button>
    </div>
  );
}
