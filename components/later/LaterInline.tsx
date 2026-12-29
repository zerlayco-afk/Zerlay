"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Later } from "./Later";
import { nextQuote } from "./LaterBuddy";

/** Later next to a heading. Tap him for a motivating line (shown in a small speech bubble). */
export function LaterInline({ size = 56, className = "", center = false }: { size?: number; className?: string; center?: boolean }) {
  const t = useTranslations("later");
  const [q, setQ] = useState(0);
  const [bounce, setBounce] = useState(0);
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <button type="button" aria-label={t("aria")} data-testid="later-inline"
        onClick={() => { setQ((p) => nextQuote(p)); setBounce((b) => b + 1); }}
        className="rounded-full transition hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-2">
        <Later size={size} mood={q ? (q % 3 === 0 ? "excited" : "happy") : "happy"} bounceKey={bounce} />
      </button>
      {q ? (
        <span className={`absolute top-[calc(100%+4px)] z-20 ${center ? "left-1/2 -translate-x-1/2" : "left-0"}`}>
          <span key={q} role="status" className={`later-bubble block w-max max-w-[min(260px,calc(100vw-48px))] rounded-2xl ${center ? "" : "rounded-tl-md"} border border-line-strong bg-ink-900 px-3 py-2 text-[13px] font-medium leading-snug text-fg shadow-xl`}>
            {t(`q${q}`)}
          </span>
        </span>
      ) : null}
    </span>
  );
}
