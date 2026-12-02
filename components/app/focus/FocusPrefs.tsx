"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Settings2 } from "lucide-react";
import { Button, Field, Input, Modal, Toggle } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { saveFocusPrefs } from "@/lib/actions/focus";

export function FocusPrefs({ prefs }: { prefs: { focus: number; short: number; long: number; sound?: boolean } }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(prefs);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setV(prefs); setOpen(true); }}><Settings2 className="size-3.5" />Intervals & sound</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Focus intervals">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Focus (min)" htmlFor="fp-f"><Input id="fp-f" type="number" min={5} max={180} value={v.focus} onChange={(e) => setV({ ...v, focus: Number(e.target.value) })} /></Field>
          <Field label="Short break" htmlFor="fp-s"><Input id="fp-s" type="number" min={1} max={30} value={v.short} onChange={(e) => setV({ ...v, short: Number(e.target.value) })} /></Field>
          <Field label="Long break" htmlFor="fp-l"><Input id="fp-l" type="number" min={5} max={60} value={v.long} onChange={(e) => setV({ ...v, long: Number(e.target.value) })} /></Field>
        </div>
        <div className="mt-2"><Toggle label="Sound when a session ends" description="A soft chime when focus or break time is up." checked={!!v.sound} onChange={(on) => setV({ ...v, sound: on })} /></div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button loading={pending} onClick={() => start(async () => { const r = await saveFocusPrefs(v); if (!r.ok) toast("error", r.error); else { toast("success", "Intervals saved"); setOpen(false); router.refresh(); } })}>Save</Button>
        </div>
      </Modal>
    </>
  );
}
