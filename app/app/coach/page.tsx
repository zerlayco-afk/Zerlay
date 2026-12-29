import type { Metadata } from "next";
import Link from "next/link";
import { LaterInline } from "@/components/later/LaterInline";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { getEntitlements } from "@/lib/server/entitlements";
import { aiConfigured, buildContext, quotaUsed } from "@/lib/server/ai";
import { CoachPatterns } from "@/components/app/coach/CoachPatterns";
import { localDay } from "@/lib/server/time";
import { CoachView } from "@/components/app/coach/CoachView";
import type { CoachMessage } from "@/lib/actions/coach";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("coach"))("title") };
}

export default async function CoachPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const { q } = await searchParams;
  if (user.is_guest) {
    const t = await getTranslations("coach");
    return (
      <section data-testid="coach-guest" className="mx-auto mt-6 max-w-lg rounded-2xl border border-violet/25 bg-gradient-to-br from-violet/[0.14] via-ink-900 to-ink-900 p-6 text-center sm:p-8">
        <span className="mx-auto flex justify-center"><LaterInline size={96} center /></span>
        <h1 className="mt-4 text-[22px] font-semibold tracking-tight">{t("guestT")}</h1>
        <p className="mt-2 text-[14px] text-fg-2">{t("guestS")}</p>
        <Link href="/signup" className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-b from-violet-2 to-violet text-[15px] font-semibold text-on-accent transition hover:brightness-110">{t("guestBtn")}</Link>
        <p className="mt-3 text-[12.5px] text-muted">{t("guestKeep")}</p>
      </section>
    );
  }
  const ent = await getEntitlements(user.id);
  const [messages, used, ctx, classes] = await Promise.all([
    sql<CoachMessage[]>`
      select id::text as id, role, content, plan, source, created_at::text as created_at, accepted_at::text as accepted_at
      from (select * from ai_messages where user_id = ${user.id} order by id desc limit 40) m order by id`,
    quotaUsed(user.id, localDay(user.timezone)),
    buildContext(user),
    user.account_type === "teacher" ? sql<{ id: string; name: string }[]>`select id, name from classes where teacher_id = ${user.id}` : Promise.resolve([] as { id: string; name: string }[]),
  ]);
  const classNames = Object.fromEntries(classes.map((c) => [c.id, c.name]));
  return <CoachView top={<CoachPatterns patterns={ctx.patterns} />} messages={messages} features={ent.plan.features} used={used} limit={ent.plan.aiDaily} aiOn={aiConfigured() && !user.is_demo} planName={ent.plan.name} initialQ={(q ?? "").slice(0, 2000)} classNames={classNames} />;
}
