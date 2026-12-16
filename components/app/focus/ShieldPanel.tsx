"use client";

import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Shield, ShieldCheck, Plus, X, Bell, Smartphone, Globe, Download, Copy } from "lucide-react";
import { Button, Card, Input, Toggle } from "@/components/app/ui";
import { useFeedback } from "@/components/app/RewardProvider";
import { newShieldPairCode, revokeShieldDevice, saveShieldList, shieldDevices } from "@/lib/actions/shield";
import { formatPairCode, normalizeDomain, SHIELD_MAX_DOMAINS, SHIELD_PRESETS } from "@/lib/shield";
import { intlLocale } from "@/lib/i18n/locale";
import type { ShieldDevice, ShieldList } from "@/lib/server/shield";

/** Seen in the last 2 minutes = the extension is polling and will apply restrictions. */
const isLive = (d: ShieldDevice) => !!d.last_seen_at && Date.now() - Date.parse(d.last_seen_at) < 120_000;

export function ShieldPanel({ initial, devices: initialDevices, active }: { initial: ShieldList; devices: ShieldDevice[]; active: boolean }) {
  const t = useTranslations("shield");
  const loc = intlLocale(useLocale());
  const { toast } = useFeedback();
  const [list, setList] = useState(initial);
  const [devices, setDevices] = useState(initialDevices);
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const [pending, start] = useTransition();

  useEffect(() => { setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission); }, []);
  // While a code is shown, refresh the device list so a new connection appears without reloading.
  useEffect(() => {
    if (!code) return;
    const i = window.setInterval(() => void shieldDevices().then((r) => {
      if (r.ok && r.data.length > devices.length) { setDevices(r.data); setCode(null); toast("success", t("connected")); }
    }), 3000);
    const end = window.setTimeout(() => setCode(null), Math.max(0, Date.parse(code.expiresAt) - Date.now()));
    return () => { window.clearInterval(i); window.clearTimeout(end); };
  }, [code, devices.length, toast, t]);

  const save = (next: ShieldList) => {
    const prev = list;
    setList(next);
    start(async () => {
      const r = await saveShieldList(next);
      if (!r.ok) { setList(prev); toast("error", r.error); return; }
      setList({ enabled: r.data.enabled, domains: r.data.domains });
    });
  };
  const add = (raw: string) => {
    const d = normalizeDomain(raw);
    if (!d) { setBad(true); return; }
    setBad(false); setDraft("");
    if (list.domains.includes(d)) return;
    if (list.domains.length >= SHIELD_MAX_DOMAINS) { toast("error", t("tooMany", { n: SHIELD_MAX_DOMAINS })); return; }
    save({ ...list, domains: [...list.domains, d] });
  };
  const presets = SHIELD_PRESETS.filter((p) => !list.domains.includes(p));
  const live = devices.some(isLive);

  return (
    <Card className="p-5 lg:col-span-12" aria-labelledby="shield-h">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`grid size-10 shrink-0 place-content-center rounded-xl ${active ? "bg-violet/20 text-violet-3" : "bg-fg/[0.05] text-muted"}`}>
            {active ? <ShieldCheck className="size-5" aria-hidden="true" /> : <Shield className="size-5" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h2 id="shield-h" className="text-[16px] font-semibold">{t("title")}</h2>
            <p className="mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>
          </div>
        </div>
        <p role="status" className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium ${active ? "bg-violet/15 text-violet-3" : "bg-fg/[0.05] text-muted"}`} data-testid="shield-status">
          <span className={`size-1.5 rounded-full ${active ? "bg-violet-3" : "bg-subtle"}`} aria-hidden="true" />
          {active ? (live ? t("statusOn") : t("statusOnNoDevice")) : t("statusOff")}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Sites */}
        <section aria-labelledby="shield-sites">
          <Toggle label={t("auto")} description={t("autoDesc")} checked={list.enabled} disabled={pending} onChange={(on) => save({ ...list, enabled: on })} />
          <h3 id="shield-sites" className="mt-2 text-[13px] font-medium text-muted">{t("sites", { n: list.domains.length, max: SHIELD_MAX_DOMAINS })}</h3>
          {list.domains.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5" data-testid="shield-domains">
              {list.domains.map((d) => (
                <li key={d} className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-ink-900 pl-2.5 pr-1 text-[13px]">
                  <Globe className="size-3.5 text-muted" aria-hidden="true" />{d}
                  <button type="button" onClick={() => save({ ...list, domains: list.domains.filter((x) => x !== d) })} disabled={pending}
                    className="relative grid size-7 place-content-center rounded-md text-muted before:absolute before:-inset-1.5 before:content-[''] hover:bg-fg/[0.06] hover:text-fg" aria-label={t("remove", { d })}><X className="size-3.5" /></button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-[13px] text-subtle">{t("noSites")}</p>}
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(draft); }}>
            <Input aria-label={t("addLabel")} placeholder={t("addPlaceholder")} value={draft} onChange={(e) => { setDraft(e.target.value); setBad(false); }}
              aria-invalid={bad} aria-describedby={bad ? "shield-bad" : undefined} className="min-w-0 flex-1" inputMode="url" autoCapitalize="none" spellCheck={false} />
            <Button type="submit" variant="secondary" disabled={!draft.trim() || pending}><Plus className="size-4" />{t("add")}</Button>
          </form>
          {bad ? <p id="shield-bad" className="mt-1.5 text-[12.5px] text-z-orange" role="alert">{t("badDomain")}</p> : null}
          {presets.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("presets")}>
              {presets.map((p) => (
                <button key={p} type="button" onClick={() => add(p)} disabled={pending}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] text-muted ring-1 ring-line-strong hover:bg-fg/[0.05] hover:text-fg"><Plus className="size-3" aria-hidden="true" />{p}</button>
              ))}
            </div>
          ) : null}
        </section>

        {/* Devices and honest limits */}
        <section aria-labelledby="shield-dev" className="flex flex-col gap-4 lg:pt-3">
          <div>
            <h3 id="shield-dev" className="text-[14px] font-medium">{t("browserTitle")}</h3>
            <p className="mt-0.5 text-[13px] text-muted">{t("browserBody")}</p>
            {devices.length ? (
              <ul className="mt-2 divide-y divide-line rounded-xl border border-line" data-testid="shield-devices">
                {devices.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{d.label || t(`kind.${d.kind}`)}</span>
                      <span className="block text-[12px] text-muted">{isLive(d) ? t("online") : d.last_seen_at ? t("seen", { when: new Date(d.last_seen_at).toLocaleString(loc, { dateStyle: "medium", timeStyle: "short" }) }) : t("neverSeen")}</span>
                    </span>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await revokeShieldDevice(d.id); if (r.ok) setDevices(r.data); else toast("error", r.error); })}>{t("disconnect")}</Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {code ? (
              <div className="mt-3 rounded-xl border border-violet/35 bg-violet/[0.07] p-3" role="status">
                <p className="text-[12.5px] text-muted">{t("codeHint")}</p>
                <p className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-[0.12em]" data-testid="shield-code">{formatPairCode(code.code)}</span>
                  <button type="button" className="grid size-8 place-content-center rounded-md text-muted hover:bg-fg/[0.06] hover:text-fg" aria-label={t("copy")}
                    onClick={() => void navigator.clipboard?.writeText(formatPairCode(code.code)).then(() => toast("success", t("copied")), () => {})}><Copy className="size-4" /></button>
                </p>
                <p className="mt-1 text-[12px] text-subtle">{t("codeExpires", { time: new Date(code.expiresAt).toLocaleTimeString(loc, { timeStyle: "short" }) })}</p>
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await newShieldPairCode(); if (r.ok) setCode(r.data); else toast("error", r.error); })}>{t("connect")}</Button>
              <a href="/downloads/zerlay-focus-shield.zip" download className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] text-violet-3 hover:bg-violet/10"><Download className="size-4" aria-hidden="true" />{t("download")}</a>
            </div>
            <p className="mt-2 text-[12px] text-subtle">{t("installNote")}</p>
          </div>

          <div className="rounded-xl bg-fg/[0.035] p-3">
            <p className="flex items-center gap-1.5 text-[13px] font-medium"><Smartphone className="size-4 text-muted" aria-hidden="true" />{t("phoneTitle")}</p>
            <p className="mt-1 text-[12.5px] text-muted">{t("phoneBody")}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[13px]"><Bell className="size-4 text-muted" aria-hidden="true" />{t(`notify.${perm}`)}</p>
            {perm === "default" ? <Button size="sm" variant="secondary" onClick={() => void Notification.requestPermission().then(setPerm)}>{t("notifyAllow")}</Button> : null}
          </div>
        </section>
      </div>
      <p className="mt-4 border-t border-line pt-3 text-[12px] text-subtle">{t("privacy")}</p>
    </Card>
  );
}
