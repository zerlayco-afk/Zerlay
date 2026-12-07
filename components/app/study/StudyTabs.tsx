"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

const TABS = [
  { href: "/app/study", key: "overview" },
  { href: "/app/flashcards", key: "flashcards" },
  { href: "/app/study/tutor", key: "tutor" },
  { href: "/app/study/tests", key: "tests" },
  { href: "/app/study/notes", key: "notes" },
  { href: "/app/study/exams", key: "exams" },
  { href: "/app/study/calendar", key: "calendar" },
  { href: "/app/study/wrapped", key: "wrapped" },
] as const;

/** Sub-navigation shared by every study page (flashcards included). */
export function StudyTabs() {
  const t = useTranslations("study.tabs");
  const path = usePathname();
  const active = (href: string) => (href === "/app/study" ? path === href : path === href || path.startsWith(href + "/"));
  return (
    <nav aria-label={t("label")} className="-mx-1 mb-5 overflow-x-auto pb-1">
      <ul className="flex min-w-max gap-1 px-1">
        {TABS.map(({ href, key }) => (
          <li key={href}>
            <Link href={href} aria-current={active(href) ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-lg px-3 text-[13px] transition-colors ${active(href) ? "bg-violet/12 font-medium text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg"}`}>
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
