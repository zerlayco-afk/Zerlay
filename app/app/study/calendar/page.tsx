import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/server/auth";
import { calendarMonth } from "@/lib/server/study";
import { localDay } from "@/lib/server/time";
import { CalendarView } from "@/components/app/study/CalendarView";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("study.calendar"))("title") };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await requireUser();
  const today = localDay(user.timezone);
  const { m } = await searchParams;
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : today.slice(0, 7);
  const [y, mo] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const data = await calendarMonth(user.id, user.timezone, from, to);
  return <CalendarView month={month} today={today} data={data} />;
}
