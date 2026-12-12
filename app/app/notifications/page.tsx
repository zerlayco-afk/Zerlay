import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { intlLocale, levelKey } from "@/lib/i18n/locale";
import { notificationText } from "@/lib/i18n/notifications";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { EmptyState, PageHeader } from "@/components/app/ui";
import { NotificationActions } from "@/components/app/settings/NotificationActions";
import { fmtDate, fmtDateTime } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("notif"))("title") };
}

export default async function NotificationsPage() {
  const user = await requireUser();
  const [t, tl, locale] = await Promise.all([getTranslations("notif"), getTranslations("levels"), getLocale()]);
  const tr = (s: string) => notificationText(s, locale, (n, name) => { const k = levelKey(n, name); return k ? tl(k.slice("levels.".length)) : name; });
  const rows = await sql<{ id: string; type: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }[]>`
    select id::text as id, type, title, body, link, read_at::text as read_at, created_at::text as created_at from notifications where user_id = ${user.id} order by created_at desc limit 100`;
  return (
    <>
      <PageHeader title={t("title")} subtitle={t.rich("subtitle", { a: (c) => <Link href="/app/settings#notifications" className="text-violet-3 underline underline-offset-2">{c}</Link> })} actions={rows.length ? <NotificationActions /> : null} />
      {rows.length === 0 ? <EmptyState icon={<Bell className="size-5" />} title={t("empty")} body={t("emptyBody")} /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900">
          {rows.map((n) => (
            <li key={n.id} className={`relative flex gap-3 px-4 py-3.5 ${n.link ? "transition hover:bg-fg/[0.03]" : ""}`}>
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-violet"}`} aria-label={n.read_at ? undefined : t("unread")} />
              <div className="min-w-0 flex-1">
                {n.link ? <Link href={n.link} className="hit-expand text-[14px] font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-violet/60">{tr(n.title)}</Link> : <p className="text-[14px] font-medium">{tr(n.title)}</p>}
                {n.body ? <p className="text-[13px] text-muted">{tr(n.body)}</p> : null}
                <p className="mt-0.5 text-[11.5px] text-subtle">{fmtDateTime(n.created_at, user.timezone, intlLocale(locale))}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
