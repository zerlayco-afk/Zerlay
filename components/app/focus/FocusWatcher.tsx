"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Timer } from "lucide-react";
import { useFeedback } from "@/components/app/RewardProvider";
import { completeFocus, type FocusSession } from "@/lib/actions/focus";
import { fmtClock, notifyDone, useClock } from "./FocusRunner";

/**
 * Keeps a running focus session visible on every app page and completes it when the timer reaches
 * zero, so the reward shows wherever the user is. Focus Mode and Execution Mode run their own timer.
 */
export function FocusWatcher({ initial }: { initial: FocusSession | null }) {
  const path = usePathname();
  const router = useRouter();
  const { reward } = useFeedback();
  const t = useTranslations("focus");
  const [session, setSession] = useState(initial);
  useEffect(() => setSession(initial), [initial]);
  const { remaining } = useClock(session);
  const handled = useRef<string | null>(null);
  const retry = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(retry.current), []);
  const ownTimer = path.startsWith("/app/focus") || path.startsWith("/app/execute");
  const live = !!session && session.kind === "focus" && session.status === "running";

  useEffect(() => {
    if (ownTimer || !live || remaining > 0 || handled.current === session!.id) return;
    handled.current = session!.id;
    const s = session!;
    notifyDone(t("notifyTitle"), t("notifyBody"));
    const attempt = () => void completeFocus(s.id, true).then((r) => {
      if (r.ok && "notYet" in r.data) { retry.current = window.setTimeout(attempt, (Math.max(1, r.data.notYet) + 0.5) * 1000); return; }
      setSession(null);
      if (r.ok && "reward" in r.data) reward(r.data.reward);
      router.refresh();
    });
    attempt();
  }, [ownTimer, live, remaining, session, reward, router]);

  if (ownTimer || !session || session.kind !== "focus" || remaining <= 0) return null;
  return (
    <Link href={session.task_id ? `/app/execute/${session.task_id}` : "/app/focus"}
      className="fixed bottom-[84px] right-4 z-[70] inline-flex h-10 items-center gap-2 rounded-full border border-violet/35 bg-ink-900/95 px-4 text-[13px] font-medium shadow-xl backdrop-blur lg:bottom-6 lg:right-6"
      aria-label={t("watcher", { time: fmtClock(remaining), paused: session.status === "paused" ? "yes" : "no" })}>
      <Timer className="size-4 text-violet-3" aria-hidden="true" />
      <span className="font-mono tabular-nums" suppressHydrationWarning>{fmtClock(remaining)}</span>
      {session.status === "paused" ? <span className="text-[12px] text-muted">{t("s.paused")}</span> : null}
    </Link>
  );
}
