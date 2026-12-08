import Link from "next/link";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";

/** Shown where a feature needs a higher plan. The server refuses the action as well; this only explains why. */
export function PlanLock({ plan, className = "" }: { plan: string; className?: string }) {
  const t = useTranslations("plans");
  return (
    <p className={`flex items-center gap-2 text-[13px] text-muted ${className}`} data-testid="plan-lock">
      <Lock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{t("lock", { plan })} <Link href="/app/billing" className="text-violet-3 underline">{t("see")}</Link></span>
    </p>
  );
}
