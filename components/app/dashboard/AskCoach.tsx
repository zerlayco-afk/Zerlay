"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LaterInline } from "@/components/later/LaterInline";
import { useTranslations } from "next-intl";

/** Home's first block: ask the AI coach anything, or tap a ready question. Guests are asked to sign up first. */
export function AskCoach({ guest }: { guest?: boolean }) {
  const t = useTranslations("dash");
  const asks = [t("ask1"), t("ask2"), t("ask3")];
  return (
    <section aria-labelledby="w-ask" data-testid="ask-coach" className="relative mb-4 overflow-hidden rounded-2xl border border-violet/25 bg-gradient-to-br from-violet/[0.14] via-ink-900 to-ink-900 p-5 sm:p-6">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-violet/25 blur-3xl" />
      <div className="relative">
        <div className="flex items-center gap-3">
          <LaterInline size={56} />
          <h2 id="w-ask" className="text-[17px] font-semibold">{t("askTitle")}</h2>
        </div>
        {guest ? (
          <>
            <p className="mt-1 text-[13.5px] text-fg-2">{t("askGuest")}</p>
            <Link href="/signup" data-testid="ask-signup" className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-6 text-[15px] font-semibold text-on-accent transition hover:brightness-110">
              {t("askSignup")} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </>
        ) : (
          <>
            <p className="mt-1 text-[13.5px] text-fg-2">{t("askSub")}</p>
            <form action="/app/coach" method="get" className="mt-4 flex gap-2">
              <label htmlFor="ask-q" className="sr-only">{t("askTitle")}</label>
              <input id="ask-q" name="q" required maxLength={2000} placeholder={t("askPlaceholder")}
                className="h-12 min-w-0 flex-1 rounded-xl border border-line-strong bg-ink-950/60 px-4 text-[15px] text-fg placeholder:text-muted focus:border-violet focus:outline-none" />
              <button type="submit" aria-label={t("askSend")} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-violet-2 to-violet px-4 text-[15px] font-semibold text-on-accent transition hover:brightness-110 sm:px-6">
                <span className="max-sm:hidden">{t("askSend")}</span><ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </form>
            <ul className="mt-3 flex flex-wrap gap-2">
              {asks.map((a) => (
                <li key={a}><Link href={`/app/coach?q=${encodeURIComponent(a)}`} className="inline-flex min-h-10 items-center rounded-full border border-line-strong px-3.5 text-[13px] text-fg-2 transition hover:border-violet/50 hover:text-fg">{a}</Link></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
