"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { setAccountType } from "@/lib/actions/profile";
import { Button, Card, CardHeader } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";

type T = "student" | "teacher" | "personal";

/** Settings: change the account type. It changes the home page and menu; nothing is deleted. */
export function AccountTypeCard({ current }: { current: T | "parent" }) {
  const t = useTranslations("auth.type");
  const ts = useTranslations("settings");
  const [v, setV] = useState<T>(current === "parent" ? "personal" : current);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  return (
    <Card className="mb-4 p-5 sm:p-6" id="account-type" aria-labelledby="s-type">
      <CardHeader id="s-type" title={ts("typeT")} subtitle={ts("typeSub")} />
      <fieldset>
        <legend className="sr-only">{t("label")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {(["student", "teacher", "personal"] as const).map((k) => (
            <label key={k} className="flex cursor-pointer flex-col rounded-xl border border-line p-3 transition-colors has-[:checked]:border-violet has-[:checked]:bg-violet/10">
              <span className="flex items-center gap-2 text-[14px] font-medium text-fg">
                <input type="radio" name="account-type" value={k} checked={v === k} onChange={() => setV(k)} className="accent-[var(--color-violet)]" />{t(k)}
              </span>
              <span className="mt-1 text-[12px] leading-snug text-muted">{t(`${k}D`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Button className="mt-3" loading={pending} disabled={v === current}
        onClick={() => start(async () => { const r = await setAccountType(v); if (!r.ok) toast("error", r.error); else { toast("success", ts("typeSaved")); router.refresh(); } })}>
        {ts("typeSave")}
      </Button>
    </Card>
  );
}
