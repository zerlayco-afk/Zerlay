"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { startDemo } from "@/lib/actions/demo";

function Submit() {
  const { pending } = useFormStatus();
  const t = useTranslations("auth");
  return (
    <button type="submit" disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet text-[15px] font-medium text-on-accent shadow-[0_8px_24px_-10px_var(--color-violet)] transition hover:brightness-110 disabled:opacity-70">
      {pending ? t("preparing") : <>{t("open")} <ArrowRight className="size-4" /></>}
    </button>
  );
}

/** Starts a demo account in the visitor's own timezone, so "today" in the sample data matches their clock. */
export function DemoStart() {
  const tz = useRef<HTMLInputElement>(null);
  useEffect(() => { if (tz.current) tz.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; }, []);
  return (
    <form action={startDemo}>
      <input ref={tz} type="hidden" name="timezone" defaultValue="UTC" />
      <Submit />
    </form>
  );
}
