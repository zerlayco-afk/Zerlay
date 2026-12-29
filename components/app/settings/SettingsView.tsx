"use client";

import { PALETTES, type PaletteId } from "@/lib/palettes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button, Card, CardHeader, Field, Input, Select, Toggle, Alert, Modal } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { updateNotificationPrefs, updatePreferences, updatePrivacy, deleteAccount, updateEmailPrefs } from "@/lib/actions/profile";
import { changePassword, resendVerification, signOutEverywhere } from "@/lib/actions/auth";
import { NOTIFICATION_TYPES, notificationEnabled } from "@/lib/notification-types";

type Props = {
  email: string; verified: boolean; username: string; timezone: string; appearance: "dark" | "light" | "system"; palette: string; locale: string;
  dailyGoal: number; weeklyGoal: number; isPublic: boolean; showActivity: boolean; prefs: Record<string, boolean>; planName: string; emailEnabled: boolean;
  emailPrefs: { weekly_summary?: boolean; product_updates?: boolean }; personalizationSaved: boolean; personalization: string;
};

export function SettingsView(p: Props) {
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const t = useTranslations("settings");
  const router = useRouter();
  const [pw, setPw] = useState({ current: "", next: "" });
  const [privacy, setPrivacy] = useState({ isPublic: p.isPublic, showActivity: p.showActivity });
  const [notif, setNotif] = useState(() => Object.fromEntries(NOTIFICATION_TYPES.map((n) => [n.id, notificationEnabled(p.prefs, n.id)])));
  const [verifyMsg, setVerifyMsg] = useState<{ text: string; link?: string | null } | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [delName, setDelName] = useState("");
  const [emailP, setEmailP] = useState({ weeklySummary: p.emailPrefs.weekly_summary !== false, productUpdates: !!p.emailPrefs.product_updates });
  const zones = useMemo(() => {
    let list: string[] = [];
    try { list = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone"); } catch {}
    // Some browsers leave UTC (and the saved zone) out of the list; keep both selectable so the select shows the real value.
    return [...new Set(["UTC", p.timezone, ...list])];
  }, [p.timezone]);

  const done = (r: { ok: boolean; error?: string }, msg: string) => { if (!r.ok) toast("error", (r as { error: string }).error); else { toast("success", msg); router.refresh(); } };

  function savePrefs(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => done(await updatePreferences({ timezone: String(f.get("tz")), appearance: f.get("appearance") as Props["appearance"], palette: (f.get("palette") as PaletteId | null) ?? undefined, locale: String(f.get("lang")) as "en" | "az" | "ru", dailyGoal: Number(f.get("daily")), weeklyGoal: Number(f.get("weekly")) }), t("prefSaved")));
  }

  return (
    <div className="grid gap-4">
      <Card className="p-5 sm:p-6" id="account" aria-labelledby="s-acc">
        <CardHeader id="s-acc" title={t("acc")} />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div>
            <p className="text-[13px] text-muted">{t("email")}</p>
            <p className="text-[14.5px]">{p.email} {p.verified ? <span className="ml-1 text-[12px] text-z-green">{t("verified")}</span> : <span className="ml-1 text-[12px] text-z-orange">{t("notVerified")}</span>}</p>
            {!p.verified ? (
              <div className="mt-2 space-y-2">
                <Button size="sm" variant="secondary" loading={pending} onClick={() => start(async () => {
                  const r = await resendVerification();
                  if (!r.ok) toast("error", r.error);
                  else setVerifyMsg(r.data.sent ? { text: t("vSent") } : { text: p.emailEnabled ? t("vFail") : t("vNoEmail"), link: r.data.devLink });
                })}>{t("resend")}</Button>
                {verifyMsg ? <Alert tone={verifyMsg.link ? "warning" : "info"}>{verifyMsg.text}{verifyMsg.link ? <> {t("devLink")} <a href={verifyMsg.link} className="break-all underline">{t("verifyNow")}</a></> : null}</Alert> : null}
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => start(async () => { await signOutEverywhere(); })}>{t("signOutAll")}</Button>
            </div>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await changePassword(pw); done(r, t("pwChanged")); if (r.ok) setPw({ current: "", next: "" }); }); }} className="space-y-3">
            <h3 className="text-[14px] font-semibold">{t("pwTitle")}</h3>
            <Field label={t("pwCur")} htmlFor="pw-c"><Input id="pw-c" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label={t("pwNew")} htmlFor="pw-n" hint={t("pwHint")}><Input id="pw-n" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <Button type="submit" variant="secondary" disabled={!pw.current || !pw.next} loading={pending}>{t("pwBtn")}</Button>
          </form>
        </div>
      </Card>

      <Card className="p-5 sm:p-6" id="preferences" aria-labelledby="s-pref">
        <CardHeader id="s-pref" title={t("pref")} subtitle={t("prefSub")} />
        <form onSubmit={savePrefs} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("theme")} htmlFor="appearance"><Select id="appearance" name="appearance" defaultValue={p.appearance}><option value="dark">{t("dark")}</option><option value="light">{t("light")}</option><option value="system">{t("system")}</option></Select></Field>
          <fieldset className="sm:col-span-2 lg:col-span-3" data-testid="palette-picker">
            <legend className="mb-2 text-[13px] font-medium text-fg-2">{t("palette")}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {PALETTES.map((pl) => (
                <label key={pl.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-[13px] transition hover:border-line-strong has-[:checked]:border-violet has-[:checked]:bg-violet/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-2">
                  <input type="radio" name="palette" value={pl.id} defaultChecked={p.palette === pl.id} className="sr-only"
                    onChange={(e) => e.currentTarget.closest(".zapp")?.setAttribute("data-palette", pl.id)} />
                  <span className="flex shrink-0 overflow-hidden rounded-full border border-line-strong" aria-hidden="true">
                    {pl.swatch.map((c) => <span key={c} className="block size-4" style={{ background: c }} />)}
                  </span>
                  <span className="truncate">{t(`pal.${pl.id}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label={t("tz")} htmlFor="tz"><Select id="tz" name="tz" defaultValue={p.timezone}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</Select></Field>
          <Field label={t("lang")} htmlFor="lang" hint={t("langHint")} className="sm:col-span-2 lg:col-span-1"><Select id="lang" name="lang" defaultValue={["en", "az", "ru"].includes(p.locale) ? p.locale : "en"}><option value="en" lang="en">English</option><option value="az" lang="az">Azərbaycan dili</option><option value="ru" lang="ru">Русский</option></Select></Field>
          <Field label={t("daily")} htmlFor="daily"><Input id="daily" name="daily" type="number" min={1} max={20} defaultValue={p.dailyGoal} /></Field>
          <Field label={t("weekly")} htmlFor="weekly"><Input id="weekly" name="weekly" type="number" min={1} max={100} defaultValue={p.weeklyGoal} /></Field>
          <div className="sm:col-span-2 lg:col-span-3"><Button type="submit" loading={pending}>{t("savePref")}</Button></div>
        </form>
        <p className="mt-4 text-[12.5px] text-muted">{t.rich("accent", { a: (c) => <Link href="/app/store?cat=other" className="text-violet-3 underline underline-offset-2 hover:no-underline">{c}</Link> })}</p>
      </Card>

      <Card className="p-5 sm:p-6" id="personalization" aria-labelledby="s-pers">
        <CardHeader id="s-pers" title={t("pers")} subtitle={t("persSub")} action={p.personalization ? <Link href="/onboarding?edit=1" className="whitespace-nowrap text-[13px] text-violet-3 hover:underline">{t("editAnswers")}</Link> : null} />
        {p.personalizationSaved ? <div className="mb-3"><Alert tone="success">{t("persSaved")}</Alert></div> : null}
        {p.personalization ? <p className="text-[13.5px] text-fg-2">{p.personalization}</p> : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong p-4">
            <p className="text-[13.5px] text-muted">{t("persEmpty")}</p>
            <Link href="/onboarding?edit=1" className="inline-flex h-9 items-center rounded-lg bg-fg px-3.5 text-[13px] font-medium text-ink-950">{t("setUp")}</Link>
          </div>
        )}
      </Card>

      <Card className="p-5 sm:p-6" id="email" aria-labelledby="s-email">
        <CardHeader id="s-email" title={t("emailT")} subtitle={p.emailEnabled ? t("emailOn") : t("emailOff")} />
        <div className="divide-y divide-line">
          <Toggle label={t("wSum")} description={t("wSumD")} checked={emailP.weeklySummary} onChange={(v) => setEmailP({ ...emailP, weeklySummary: v })} />
          <Toggle label={t("upd")} description={t("updD")} checked={emailP.productUpdates} onChange={(v) => setEmailP({ ...emailP, productUpdates: v })} />
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updateEmailPrefs(emailP), t("emailSaved")))}>{t("saveEmail")}</Button>
      </Card>

      <Card className="p-5 sm:p-6" id="notifications" aria-labelledby="s-not">
        <CardHeader id="s-not" title={t("notif")} subtitle={t("notifSub")} />
        <div className="divide-y divide-line">
          {NOTIFICATION_TYPES.map((n) => <Toggle key={n.id} label={t(`n.${n.id}.label`)} description={t(`n.${n.id}.desc`)} checked={notif[n.id]} onChange={(v) => setNotif({ ...notif, [n.id]: v })} />)}
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updateNotificationPrefs(notif), t("notifSaved")))}>{t("saveNotif")}</Button>
      </Card>

      <Card className="p-5 sm:p-6" id="privacy" aria-labelledby="s-priv">
        <CardHeader id="s-priv" title={t("priv")} />
        <div className="divide-y divide-line">
          <Toggle label={t("pub")} description={t("pubD")} checked={privacy.isPublic} onChange={(v) => setPrivacy({ ...privacy, isPublic: v })} />
          <Toggle label={t("act")} description={t("actD")} checked={privacy.showActivity} onChange={(v) => setPrivacy({ ...privacy, showActivity: v })} />
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updatePrivacy(privacy), t("privSaved")))}>{t("savePriv")}</Button>
      </Card>

      <Card className="p-5 sm:p-6" aria-labelledby="s-sub">
        <CardHeader id="s-sub" title={t("sub")} subtitle={t("subSub", { plan: p.planName })} action={<Link href="/app/billing" className="text-[13px] text-violet-3 hover:underline">{t("manage")}</Link>} />
      </Card>

      <Card className="border-z-pink/25 p-5 sm:p-6" aria-labelledby="s-del">
        <CardHeader id="s-del" title={t("del")} subtitle={t("delSub")} />
        <Button variant="danger" onClick={() => setDelOpen(true)}>{t("delBtn")}</Button>
        <Modal open={delOpen} onClose={() => setDelOpen(false)} title={t("delQ")}>
          <p className="text-[14px] text-muted">{t.rich("delType", { name: p.username, b: (c) => <strong className="text-fg">{c}</strong> })}</p>
          <Input className="mt-3" value={delName} onChange={(e) => setDelName(e.target.value)} aria-label={t("username")} />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDelOpen(false)}>{t("cancel")}</Button>
            <Button variant="danger" disabled={delName !== p.username} loading={pending} onClick={() => start(async () => { const r = await deleteAccount(delName); if (!r.ok) toast("error", r.error); else window.location.href = "/"; })}>{t("delPerm")}</Button>
          </div>
        </Modal>
      </Card>
    </div>
  );
}
