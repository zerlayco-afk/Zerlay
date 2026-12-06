"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Button, Card, CardHeader, Field, Input, Select, Toggle, Alert, Modal } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { updateNotificationPrefs, updatePreferences, updatePrivacy, deleteAccount, updateEmailPrefs } from "@/lib/actions/profile";
import { changePassword, resendVerification, signOutEverywhere } from "@/lib/actions/auth";
import { NOTIFICATION_TYPES, notificationEnabled } from "@/lib/notification-types";

type Props = {
  email: string; verified: boolean; username: string; timezone: string; appearance: "dark" | "light" | "system"; locale: string;
  dailyGoal: number; weeklyGoal: number; isPublic: boolean; showActivity: boolean; prefs: Record<string, boolean>; planName: string; emailEnabled: boolean;
  emailPrefs: { weekly_summary?: boolean; product_updates?: boolean }; personalizationSaved: boolean; personalization: string;
};

export function SettingsView(p: Props) {
  const [pending, start] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  const [pw, setPw] = useState({ current: "", next: "" });
  const [privacy, setPrivacy] = useState({ isPublic: p.isPublic, showActivity: p.showActivity });
  const [notif, setNotif] = useState(() => Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t.id, notificationEnabled(p.prefs, t.id)])));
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
    start(async () => done(await updatePreferences({ timezone: String(f.get("tz")), appearance: f.get("appearance") as Props["appearance"], locale: String(f.get("lang")) as "en" | "az" | "ru", dailyGoal: Number(f.get("daily")), weeklyGoal: Number(f.get("weekly")) }), "Preferences saved"));
  }

  return (
    <div className="grid gap-4">
      <Card className="p-5 sm:p-6" id="account" aria-labelledby="s-acc">
        <CardHeader id="s-acc" title="Account & security" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div>
            <p className="text-[13px] text-muted">Email</p>
            <p className="text-[14.5px]">{p.email} {p.verified ? <span className="ml-1 text-[12px] text-z-green">Verified</span> : <span className="ml-1 text-[12px] text-z-orange">Not verified</span>}</p>
            {!p.verified ? (
              <div className="mt-2 space-y-2">
                <Button size="sm" variant="secondary" loading={pending} onClick={() => start(async () => {
                  const r = await resendVerification();
                  if (!r.ok) toast("error", r.error);
                  else setVerifyMsg(r.data.sent ? { text: "Verification email sent. Check your inbox." } : { text: p.emailEnabled ? "We couldn’t send the email. Please try again later." : "Email sending isn’t configured on this server yet.", link: r.data.devLink });
                })}>Resend verification email</Button>
                {verifyMsg ? <Alert tone={verifyMsg.link ? "warning" : "info"}>{verifyMsg.text}{verifyMsg.link ? <> Development link: <a href={verifyMsg.link} className="break-all underline">verify now</a></> : null}</Alert> : null}
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => start(async () => { await signOutEverywhere(); })}>Sign out on all devices</Button>
            </div>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await changePassword(pw); done(r, "Password changed"); if (r.ok) setPw({ current: "", next: "" }); }); }} className="space-y-3">
            <h3 className="text-[14px] font-semibold">Change password</h3>
            <Field label="Current password" htmlFor="pw-c"><Input id="pw-c" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" htmlFor="pw-n" hint="At least 8 characters. You’ll be signed out on other devices."><Input id="pw-n" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <Button type="submit" variant="secondary" disabled={!pw.current || !pw.next} loading={pending}>Update password</Button>
          </form>
        </div>
      </Card>

      <Card className="p-5 sm:p-6" id="preferences" aria-labelledby="s-pref">
        <CardHeader id="s-pref" title="Appearance & preferences" subtitle="Your timezone decides when your day (and streak) starts." />
        <form onSubmit={savePrefs} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Theme" htmlFor="appearance"><Select id="appearance" name="appearance" defaultValue={p.appearance}><option value="dark">Dark</option><option value="light">Light</option><option value="system">Match system</option></Select></Field>
          <Field label="Timezone" htmlFor="tz"><Select id="tz" name="tz" defaultValue={p.timezone}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</Select></Field>
          <Field label="Language" htmlFor="lang" hint="Azerbaijani and Russian are drafts and still need a native-speaker review." className="sm:col-span-2 lg:col-span-1"><Select id="lang" name="lang" defaultValue={["en", "az", "ru"].includes(p.locale) ? p.locale : "en"}><option value="en" lang="en">English</option><option value="az" lang="az">Azərbaycan dili</option><option value="ru" lang="ru">Русский</option></Select></Field>
          <Field label="Daily goal (tasks)" htmlFor="daily"><Input id="daily" name="daily" type="number" min={1} max={20} defaultValue={p.dailyGoal} /></Field>
          <Field label="Weekly goal (tasks)" htmlFor="weekly"><Input id="weekly" name="weekly" type="number" min={1} max={100} defaultValue={p.weeklyGoal} /></Field>
          <div className="sm:col-span-2 lg:col-span-3"><Button type="submit" loading={pending}>Save preferences</Button></div>
        </form>
        <p className="mt-4 text-[12.5px] text-muted">Accent colours and backgrounds are in the <Link href="/app/store?tab=themes" className="text-violet-3 hover:underline">Rewards Store</Link>.</p>
      </Card>

      <Card className="p-5 sm:p-6" id="personalization" aria-labelledby="s-pers">
        <CardHeader id="s-pers" title="Personalisation" subtitle="Your goals, challenges, schedule and priorities. The dashboard and AI coach use them." action={p.personalization ? <Link href="/onboarding?edit=1" className="whitespace-nowrap text-[13px] text-violet-3 hover:underline">Edit answers</Link> : null} />
        {p.personalizationSaved ? <div className="mb-3"><Alert tone="success">Personalisation saved.</Alert></div> : null}
        {p.personalization ? <p className="text-[13.5px] text-fg-2">{p.personalization}</p> : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong p-4">
            <p className="text-[13.5px] text-muted">You haven’t added your goals yet. It takes about a minute and makes the coach’s plans fit you.</p>
            <Link href="/onboarding?edit=1" className="inline-flex h-9 items-center rounded-lg bg-fg px-3.5 text-[13px] font-medium text-ink-950">Set up</Link>
          </div>
        )}
      </Card>

      <Card className="p-5 sm:p-6" id="email" aria-labelledby="s-email">
        <CardHeader id="s-email" title="Email preferences" subtitle={p.emailEnabled ? "Account emails (verification, password reset, billing) are always sent." : "Email sending isn’t configured on this server yet, so no emails are sent."} />
        <div className="divide-y divide-line">
          <Toggle label="Weekly summary" description="A short Monday email with last week’s progress." checked={emailP.weeklySummary} onChange={(v) => setEmailP({ ...emailP, weeklySummary: v })} />
          <Toggle label="Product updates" description="Occasional news about new ZERLAY features." checked={emailP.productUpdates} onChange={(v) => setEmailP({ ...emailP, productUpdates: v })} />
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updateEmailPrefs(emailP), "Email preferences saved"))}>Save email preferences</Button>
      </Card>

      <Card className="p-5 sm:p-6" id="notifications" aria-labelledby="s-not">
        <CardHeader id="s-not" title="Notifications" subtitle="In-app notifications. We keep them to what’s useful." />
        <div className="divide-y divide-line">
          {NOTIFICATION_TYPES.map((t) => <Toggle key={t.id} label={t.label} description={t.description} checked={notif[t.id]} onChange={(v) => setNotif({ ...notif, [t.id]: v })} />)}
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updateNotificationPrefs(notif), "Notification settings saved"))}>Save notification settings</Button>
      </Card>

      <Card className="p-5 sm:p-6" id="privacy" aria-labelledby="s-priv">
        <CardHeader id="s-priv" title="Privacy" />
        <div className="divide-y divide-line">
          <Toggle label="Public profile" description="Others can find you, view your profile and see you on the global leaderboard." checked={privacy.isPublic} onChange={(v) => setPrivacy({ ...privacy, isPublic: v })} />
          <Toggle label="Show my activity" description="Show XP, streaks and achievements to others (including friends and leaderboards). Turn off to keep them private." checked={privacy.showActivity} onChange={(v) => setPrivacy({ ...privacy, showActivity: v })} />
        </div>
        <Button className="mt-3" loading={pending} onClick={() => start(async () => done(await updatePrivacy(privacy), "Privacy settings saved"))}>Save privacy settings</Button>
      </Card>

      <Card className="p-5 sm:p-6" aria-labelledby="s-sub">
        <CardHeader id="s-sub" title="Subscription" subtitle={`You’re on the ${p.planName} plan.`} action={<Link href="/app/billing" className="text-[13px] text-violet-3 hover:underline">Manage subscription</Link>} />
      </Card>

      <Card className="border-z-pink/25 p-5 sm:p-6" aria-labelledby="s-del">
        <CardHeader id="s-del" title="Delete account" subtitle="Permanently deletes your account, tasks, XP and rewards. This can’t be undone." />
        <Button variant="danger" onClick={() => setDelOpen(true)}>Delete my account</Button>
        <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Delete your account?">
          <p className="text-[14px] text-muted">Type your username <strong className="text-fg">{p.username}</strong> to confirm.</p>
          <Input className="mt-3" value={delName} onChange={(e) => setDelName(e.target.value)} aria-label="Username" />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={delName !== p.username} loading={pending} onClick={() => start(async () => { const r = await deleteAccount(delName); if (!r.ok) toast("error", r.error); else window.location.href = "/"; })}>Delete permanently</Button>
          </div>
        </Modal>
      </Card>
    </div>
  );
}
