"use client";

import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Modal, Textarea, Alert } from "@/components/app/ui";
import { reportUser } from "@/lib/actions/social";

export function ReportButton({ userId }: { userId: string }) {
  const t = useTranslations("pub");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => { setMsg(null); setOpen(true); }}><Flag className="size-3.5" />{t("report")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("reportTitle")}>
        {msg ? <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert> : null}
        {!msg?.ok ? (
          <>
            <label htmlFor="rep" className="mt-2 block text-[13px] text-fg-2">{t("reportQ")}</label>
            <Textarea id="rep" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="mt-1.5" />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
              <Button loading={pending} onClick={() => start(async () => { const r = await reportUser(userId, reason); setMsg(r.ok ? { ok: true, text: t("thanks") } : { ok: false, text: r.error }); })}>{t("send")}</Button>
            </div>
          </>
        ) : null}
      </Modal>
    </>
  );
}
