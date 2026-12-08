import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bot, CalendarDays, ClipboardCheck, GraduationCap, Layers, NotebookPen, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/server/auth";
import { aiConfigured } from "@/lib/server/ai";
import { listDecks, reviewStats } from "@/lib/server/flashcards";
import { listExams, listTests, streakLeague, studyLeague } from "@/lib/server/study";
import { LeagueCard } from "@/components/app/study/LeagueCard";
import { localDay, weekStart } from "@/lib/server/time";
import { examPlan } from "@/lib/study/exam";
import { ButtonLink, Card, CardHeader, PageHeader } from "@/components/app/ui";
import { AiStatus } from "@/components/app/study/AiBadge";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study"))("title") };
}

export default async function StudyHub() {
  const user = await requireUser();
  const t = await getTranslations("study");
  const today = localDay(user.timezone);
  const [decks, stats, exams, tests, league, streaks] = await Promise.all([
    listDecks(user.id), reviewStats(user.id), listExams(user.id, today), listTests(user.id), studyLeague(user.id, user.timezone, weekStart(today)), streakLeague(user.id),
  ]);
  const due = decks.reduce((a, d) => a + d.due, 0);
  const upcoming = exams.filter((e) => e.exam_date >= today).slice(0, 3);
  const tools = [
    { href: "/app/flashcards", icon: Layers, key: "flashcards" },
    { href: "/app/study/tutor", icon: Bot, key: "tutor" },
    { href: "/app/study/tests", icon: ClipboardCheck, key: "tests" },
    { href: "/app/study/notes", icon: NotebookPen, key: "notes" },
    { href: "/app/study/exams", icon: GraduationCap, key: "exams" },
    { href: "/app/study/calendar", icon: CalendarDays, key: "calendar" },
    { href: "/app/study/wrapped", icon: Sparkles, key: "wrapped" },
  ] as const;

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} actions={due > 0 ? <ButtonLink href="/app/flashcards/review">{t("hub.review", { n: due })}</ButtonLink> : null} />
      <AiStatus ai={aiConfigured()} demo={user.is_demo} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <CardHeader title={t("hub.todayT")} />
          <ul className="grid gap-3 sm:grid-cols-3">
            <li className="rounded-xl border border-line p-3"><p className="font-display text-[24px] font-semibold text-fg">{due}</p><p className="text-[12.5px] text-muted">{t("hub.due")}</p></li>
            <li className="rounded-xl border border-line p-3"><p className="font-display text-[24px] font-semibold text-fg">{stats.today}</p><p className="text-[12.5px] text-muted">{t("hub.reviewed")}</p></li>
            <li className="rounded-xl border border-line p-3"><p className="font-display text-[24px] font-semibold text-fg">{tests.filter((x) => x.attempts > 0).length}</p><p className="text-[12.5px] text-muted">{t("hub.testsTaken")}</p></li>
          </ul>
          <h3 className="mb-2 mt-5 text-[14px] font-medium text-fg">{t("hub.examsT")}</h3>
          {upcoming.length ? (
            <ul className="space-y-2">
              {upcoming.map((e) => {
                const p = examPlan({ today, examDate: e.exam_date, newCards: e.new_cards, dueToday: e.due_cards });
                return <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2 text-[14px]"><Link href="/app/study/exams" className="font-medium text-fg hover:underline">{e.title}</Link><span className="text-muted">{p.daysLeft === 0 ? t("exams.today") : t("exams.daysLeft", { n: p.daysLeft })}{e.deck_id ? ` · ${t("hub.target", { n: p.target })}` : ""}</span></li>;
              })}
            </ul>
          ) : <p className="text-[14px] text-muted">{t("hub.noExams")} <Link href="/app/study/exams" className="text-violet-3 underline">{t("hub.addExam")}</Link></p>}
        </Card>
        <LeagueCard study={league} streaks={streaks} />
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tools.map(({ href, icon: Icon, key }) => (
          <li key={key}>
            <Link href={href} className="flex h-full flex-col gap-2 rounded-2xl border border-line bg-ink-900 p-4 transition-colors hover:border-violet/40">
              <Icon className="size-5 text-violet-3" aria-hidden="true" />
              <span className="text-[14.5px] font-medium text-fg">{t(`tabs.${key}`)}</span>
              <span className="text-[12.5px] text-muted">{t(`hub.tool.${key}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
