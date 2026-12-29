"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Card, CardHeader } from "@/components/app/ui";

type Row = { id: string; display_name: string; points: number; me: boolean; rank: number };

/** Study league (this week's study points) and streak league (current streak in days). Public profiles only. */
export function LeagueCard({ study, streaks }: { study: Row[]; streaks: Row[] }) {
  const t = useTranslations("study.league");
  const [tab, setTab] = useState<"study" | "streak">("study");
  const rows = tab === "study" ? study : streaks;
  return (
    <Card className="p-5">
      <CardHeader title={t("title")} subtitle={tab === "study" ? t("subtitle") : t("streakSub")} />
      <div role="tablist" aria-label={t("title")} className="mb-3 inline-flex rounded-full border border-line p-0.5 text-[12.5px]">
        {(["study", "streak"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-full px-3.5 py-1 transition-colors sm:min-h-0 ${tab === k ? "bg-fg text-ink-950" : "text-muted hover:text-fg"}`}>{t(`tab.${k}`)}</button>
        ))}
      </div>
      <ol className="space-y-1.5 text-[14px]" data-testid={`league-${tab}`}>
        {rows.map((r) => (
          <li key={r.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${r.me ? "bg-violet/10 font-medium" : ""}`}>
            <span className="w-6 text-right tabular-nums text-muted">{r.rank}</span>
            <span className="min-w-0 flex-1 truncate text-fg">{r.me ? t("you") : r.display_name}</span>
            <span className="tabular-nums text-fg-2">{tab === "study" ? t("points", { n: r.points }) : t("days", { n: r.points })}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12px] text-muted">{tab === "study" ? t("how") : t("streakHow")}</p>
    </Card>
  );
}
