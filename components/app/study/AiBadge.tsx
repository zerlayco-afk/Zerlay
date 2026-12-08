"use client";

import { useTranslations } from "next-intl";
import { Pill } from "@/components/app/ui";

/** Says honestly where a result came from: the AI model, or simple rules without AI. */
export function SourceBadge({ source }: { source: "ai" | "offline" | "deck" | "match" | "text" }) {
  const t = useTranslations("study.source");
  return <Pill tone={source === "ai" ? "violet" : "neutral"}>{t(source === "text" ? "offline" : source)}</Pill>;
}

/** Banner shown when the AI service is not set up on this server (or the account is a demo). */
export function AiStatus({ ai, demo }: { ai: boolean; demo: boolean }) {
  const t = useTranslations("study.aiStatus");
  if (ai && !demo) return null;
  return <p className="mb-4 rounded-xl border border-line bg-fg/[0.03] px-4 py-3 text-[13.5px] text-fg-2" role="note">{demo ? t("demo") : t("off")}</p>;
}
