"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Alert, Button, Card, CardHeader } from "@/components/app/ui";
import { approveParent, createParentInvite, revokeParentLink } from "@/lib/actions/parents";

type Link = { id: string; code: string | null; status: "invited" | "pending" | "active"; expires_at: string; other: string | null };

/** Student side of the optional parent portal: invite with a code, approve, and revoke at any time. */
export function ParentAccessCard({ links }: { links: Link[] }) {
  const t = useTranslations("parent.settings");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    start(async () => { setErr(null); const r = await fn(); if (!r.ok) setErr(r.error ?? ""); router.refresh(); });
  };
  return (
    <Card className="mb-5 p-5 sm:p-6" id="parents" aria-labelledby="parents-h">
      <CardHeader id="parents-h" title={t("title")} subtitle={t("subtitle")} />
      <ul className="mb-3 list-disc space-y-1 pl-5 text-[13px] text-fg-2">
        <li>{t("sees")}</li>
        <li>{t("never")}</li>
      </ul>
      {err ? <div className="mb-3"><Alert tone="error">{err}</Alert></div> : null}
      {links.length ? (
        <ul className="mb-3 divide-y divide-line rounded-xl border border-line" data-testid="parent-links">
          {links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 text-[14px]" data-status={l.status}>
              {l.status === "invited" ? (
                <>
                  <span className="min-w-0 flex-1"><span className="font-mono text-[15px] font-semibold tracking-[0.2em] text-fg" data-testid="parent-code">{l.code}</span>
                    <span className="block text-[12px] text-muted">{t("expires", { date: new Date(l.expires_at).toLocaleDateString(locale, { day: "numeric", month: "short" }) })}</span></span>
                  <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => revokeParentLink(l.id))}>{t("cancel")}</Button>
                </>
              ) : l.status === "pending" ? (
                <>
                  <span className="min-w-0 flex-1 text-fg">{t("wants", { name: l.other ?? "" })}</span>
                  <Button size="sm" loading={pending} onClick={() => run(() => approveParent(l.id))}>{t("approve")}</Button>
                  <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => revokeParentLink(l.id))}>{t("decline")}</Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-fg">{t("linked", { name: l.other ?? "" })}</span>
                  <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => revokeParentLink(l.id), t("revokeConfirm", { name: l.other ?? "" }))}>{t("revoke")}</Button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <Button variant="secondary" loading={pending} onClick={() => run(() => createParentInvite())}>{t("create")}</Button>
      <p className="mt-2 text-[12px] text-muted">{t("how")}</p>
    </Card>
  );
}
