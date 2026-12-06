"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { Button, Field, Input, Modal, Textarea } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { updateProfile } from "@/lib/actions/profile";

export function EditProfile({ name, username, bio }: { name: string; username: string; bio: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const t = useTranslations("prof");
  const router = useRouter();
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const r = await updateProfile({ displayName: String(f.get("name")), username: String(f.get("username")), bio: String(f.get("bio")) });
      if (!r.ok) { setError(r.error); return; }
      toast("success", t("saved")); setOpen(false); router.refresh();
    });
  }
  return (
    <>
      <Button variant="secondary" onClick={() => { setError(null); setOpen(true); }}><Pencil className="size-4" />{t("edit")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("edit")}>
        <form onSubmit={save} className="space-y-4">
          {error ? <p role="alert" className="rounded-lg bg-z-pink/10 px-3 py-2 text-[13px] text-z-pink">{error}</p> : null}
          <Field label={t("name")} htmlFor="pf-name"><Input id="pf-name" name="name" defaultValue={name} maxLength={40} required /></Field>
          <Field label={t("username")} htmlFor="pf-user" hint={t("userHint")}><Input id="pf-user" name="username" defaultValue={username} maxLength={24} required /></Field>
          <Field label={t("bio")} htmlFor="pf-bio"><Textarea id="pf-bio" name="bio" defaultValue={bio} maxLength={200} placeholder={t("bioPh")} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>{t("cancel")}</Button><Button type="submit" loading={pending}>{t("save")}</Button></div>
        </form>
      </Modal>
    </>
  );
}
