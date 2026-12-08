import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Bot, ClipboardCheck, GraduationCap, Layers, School, UserPlus, AlertTriangle } from "lucide-react";
import { intlLocale } from "@/lib/i18n/locale";
import { studentHome, teacherHome } from "@/lib/server/home";
import { Card, CardHeader } from "@/components/app/ui";

const tile = "flex items-center gap-3 rounded-xl border border-line p-3 transition-colors hover:border-violet/40";

/** Role-specific first block on the home page. Personal accounts see nothing extra. */
export async function RoleHome({ type, userId, today }: { type: string; userId: string; today: string }) {
  if (type !== "student" && type !== "teacher") return null;
  const [t, locale] = await Promise.all([getTranslations("home"), getLocale()]);
  const loc = intlLocale(locale);
  const date = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" });

  if (type === "student") {
    const h = await studentHome(userId, today);
    return (
      <Card className="mb-4 p-5" aria-labelledby="rh-student">
        <CardHeader id="rh-student" title={t("studentT")} action={<Link href="/app/study" className="inline-flex items-center gap-1 text-[13px] text-violet-3 hover:underline">{t("openStudy")}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>} />
        <div className="grid gap-3 md:grid-cols-[1.4fr_1fr]">
          <div>
            <h3 className="mb-2 text-[13px] font-medium text-fg-2">{t("assignmentsT")}</h3>
            {h.assignments.length ? (
              <ul className="space-y-1.5">
                {h.assignments.map((a) => (
                  <li key={a.id}>
                    <Link href={a.kind === "test" && a.test_id ? `/app/study/tests/${a.test_id}?a=${a.id}` : `/app/classes/${a.class_id}`} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-[14px] hover:bg-fg/[0.04]">
                      <span className="min-w-0 truncate font-medium text-fg">{a.title} <span className="font-normal text-muted">· {a.class_name}</span></span>
                      <span className={`shrink-0 text-[12.5px] ${a.due_date && a.due_date < today ? "text-z-orange" : "text-muted"}`}>{a.due_date ? (a.due_date < today ? t("overdueOn", { d: date(a.due_date) }) : t("dueOn", { d: date(a.due_date) })) : t("noDue")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-[14px] text-muted">{t("noAssignments")} <Link href="/app/classes" className="text-violet-3 underline">{t("joinClass")}</Link></p>}
          </div>
          <ul className="grid gap-2">
            <li><Link href="/app/flashcards/review" className={tile}><Layers className="size-5 text-violet-3" aria-hidden="true" /><span className="text-[14px] text-fg">{t("cardsDue", { n: h.dueCards })}</span></Link></li>
            <li><Link href="/app/study/exams" className={tile}><GraduationCap className="size-5 text-violet-3" aria-hidden="true" /><span className="text-[14px] text-fg">{h.exam ? t("examIn", { title: h.exam.title, n: h.exam.days }) : t("noExam")}</span></Link></li>
            <li className="grid grid-cols-2 gap-2">
              <Link href="/app/study/tutor" className={tile}><Bot className="size-5 text-violet-3" aria-hidden="true" /><span className="text-[14px] text-fg">{t("tutor")}</span></Link>
              <Link href="/app/study/tests" className={tile}><ClipboardCheck className="size-5 text-violet-3" aria-hidden="true" /><span className="text-[14px] text-fg">{t("tests")}</span></Link>
            </li>
          </ul>
        </div>
      </Card>
    );
  }

  const h = await teacherHome(userId, today);
  return (
    <Card className="mb-4 p-5" aria-labelledby="rh-teacher">
      <CardHeader id="rh-teacher" title={t("teacherT")} action={<Link href="/app/classes" className="inline-flex items-center gap-1 text-[13px] text-violet-3 hover:underline">{t("openClasses")}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>} />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([[School, t("classesN"), h.counts.classes], [GraduationCap, t("studentsN"), h.counts.students], [UserPlus, t("requestsN"), h.counts.pending], [AlertTriangle, t("overdueN"), h.counts.overdue]] as const).map(([Icon, label, n]) => (
          <li key={label} className="flex flex-col justify-between rounded-xl border border-line p-3">
            <p className="flex items-start gap-1.5 text-[12.5px] leading-snug text-muted"><Icon className="mt-[2px] size-3.5 shrink-0" aria-hidden="true" />{label}</p>
            <p className="mt-1 font-display text-[24px] font-semibold text-fg">{n}</p>
          </li>
        ))}
      </ul>
      {h.classes.length ? (
        <ul className="mt-3 space-y-1">
          {h.classes.map((c) => (
            <li key={c.id}><Link href={`/app/classes/${c.id}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[14px] hover:bg-fg/[0.04]"><span className="truncate font-medium text-fg">{c.name}</span><span className="shrink-0 text-[12.5px] text-muted">{t("classLine", { s: c.students, p: c.pending })}</span></Link></li>
          ))}
        </ul>
      ) : <p className="mt-3 text-[14px] text-muted">{t("noClasses")} <Link href="/app/classes" className="text-violet-3 underline">{t("createClass")}</Link></p>}
    </Card>
  );
}
