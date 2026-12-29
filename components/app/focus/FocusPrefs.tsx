"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Settings2 } from "lucide-react";
import { Button, Field, Input, Modal, Toggle } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { saveFocusPrefs } from "@/lib/actions/focus";

export function FocusPrefs({ prefs }: { prefs: { focus: number; short: number; long: number; sound?: boolean } }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(prefs);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const t = useTranslations("focus");
  const router = useRouter();
  // The round settings button on the timer card opens this same dialog.
  useEffect(() => {
    const on = () => { setV(prefs); setOpen(true); };
    window.addEventListener("zerlay:focus-prefs", on);
    return () => window.removeEventListener("zerlay:focus-prefs", on);
  }, [prefs]);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setV(prefs); setOpen(true); }}><Settings2 className="size-3.5" />{t("prefsBtn")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("prefsTitle")}>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t("pFocus")} htmlFor="fp-f"><Input id="fp-f" type="number" min={5} max={180} value={v.focus} onChange={(e) => setV({ ...v, focus: Number(e.target.value) })} /></Field>
          <Field label={t("pShort")} htmlFor="fp-s"><Input id="fp-s" type="number" min={1} max={30} value={v.short} onChange={(e) => setV({ ...v, short: Number(e.target.value) })} /></Field>
          <Field label={t("pLong")} htmlFor="fp-l"><Input id="fp-l" type="number" min={5} max={60} value={v.long} onChange={(e) => setV({ ...v, long: Number(e.target.value) })} /></Field>
        </div>
        <div className="mt-2"><Toggle label={t("sound")} description={t("soundDesc")} checked={!!v.sound} onChange={(on) => setV({ ...v, sound: on })} /></div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button>
          <Button loading={pending} onClick={() => start(async () => { const r = await saveFocusPrefs(v); if (!r.ok) toast("error", r.error); else { toast("success", t("saved")); setOpen(false); router.refresh(); } })}>{t("save")}</Button>
        </div>
      </Modal>
    </>
  );
}
