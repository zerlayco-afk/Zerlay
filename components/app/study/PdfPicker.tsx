"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { Button } from "@/components/app/ui";

/**
 * "Use a PDF": uploads the file to the server, which reads its text in memory (the file is not stored) and returns
 * the text for the form. Up to 10 MB and 50 pages; scanned pages without text can't be read.
 */
export function PdfPicker({ id, onText, disabled }: { id: string; onText: (text: string) => void; disabled?: boolean }) {
  const t = useTranslations("study.pdf");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    if (file.size > 10 * 1024 * 1024) { setMsg({ tone: "error", text: t("tooBig") }); return; }
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await fetch("/api/study/pdf", { method: "POST", body: fd });
      const j = (await r.json().catch(() => null)) as { ok: boolean; error?: string; text?: string; pages?: number; truncated?: boolean } | null;
      if (!j?.ok || !j.text) { setMsg({ tone: "error", text: j?.error ?? t("failed") }); return; }
      onText(j.text);
      setMsg({ tone: "ok", text: `${t("read", { pages: j.pages ?? 0, name: file.name })}${j.truncated ? ` ${t("truncated")}` : ""}` });
    } catch {
      setMsg({ tone: "error", text: t("failed") });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} id={id} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} disabled={disabled || busy} />
      <Button type="button" size="sm" variant="secondary" loading={busy} disabled={disabled} onClick={() => input.current?.click()}>
        <FileText className="size-3.5" aria-hidden="true" />{busy ? t("reading") : t("use")}
      </Button>
      <span className="text-[12.5px] text-muted">{t("limits")}</span>
      {msg ? <p role="status" data-testid="pdf-status" className={`w-full text-[12.5px] ${msg.tone === "error" ? "text-z-orange" : "text-z-green"}`}>{msg.text}</p> : null}
    </div>
  );
}
