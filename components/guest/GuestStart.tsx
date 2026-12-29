"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { startGuest } from "@/lib/actions/guest";

function Submit() {
  const { pending } = useFormStatus();
  const t = useTranslations("auth");
  return (
    <button type="submit" disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet text-[15px] font-medium text-on-accent shadow-[0_8px_24px_-10px_var(--color-violet)] transition hover:brightness-110 disabled:opacity-70">
      {pending ? t("preparing") : <>{t("guestGo")} <ArrowRight className="size-4" /></>}
    </button>
  );
}

/** Opens the app as a guest in the visitor's timezone. Submits by itself once, so "Start free" feels instant. */
export function GuestStart() {
  const form = useRef<HTMLFormElement>(null);
  const tz = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tz.current) tz.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    form.current?.requestSubmit();
  }, []);
  return (
    <form ref={form} action={startGuest}>
      <input ref={tz} type="hidden" name="timezone" defaultValue="UTC" />
      <Submit />
    </form>
  );
}
