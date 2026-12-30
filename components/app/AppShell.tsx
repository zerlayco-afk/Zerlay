"use client";

import { LaterBuddy } from "@/components/later/LaterBuddy";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  LayoutDashboard, ListTodo, FolderKanban, Sparkles, Timer, Trophy, Store, Medal, ChartColumn, User, Settings, CreditCard,
  Bell, Flame, Menu, X, LogOut, ShieldCheck, CheckCheck, Zap, Orbit, GraduationCap, School, Users, Globe2,
} from "lucide-react";
import { LogoMark } from "@/components/ui/Logo";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { UserAvatar, TierBadge } from "./UserAvatar";
import { RewardProvider } from "./RewardProvider";
import { FocusWatcher } from "./focus/FocusWatcher";
import type { FocusSession } from "@/lib/actions/focus";
import { listNotifications, markNotificationsRead, type NotificationRow } from "@/lib/actions/notifications";
import { logout } from "@/lib/actions/auth";
import { fmtDateTime } from "@/lib/format";
import { useLocale, useTranslations } from "next-intl";
import { notificationText } from "@/lib/i18n/notifications";
import { levelKey } from "@/lib/i18n/locale";
import { HtmlLang } from "@/components/HtmlLang";

/** `label` is a key in messages: shell.nav.<label>. */
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };
const I = {
  home: { href: "/app", label: "home", icon: LayoutDashboard },
  tasks: { href: "/app/tasks", label: "tasks", icon: ListTodo },
  projects: { href: "/app/projects", label: "projects", icon: FolderKanban },
  coach: { href: "/app/coach", label: "coach", icon: Sparkles },
  focus: { href: "/app/focus", label: "focus", icon: Timer },
  study: { href: "/app/study", label: "study", icon: GraduationCap },
  classes: { href: "/app/classes", label: "classes", icon: School },
  parent: { href: "/app/parent", label: "parent", icon: Users },
  xp: { href: "/app/xp", label: "xp", icon: Zap },
  challenges: { href: "/app/challenges", label: "challenges", icon: Trophy },
  galaxy: { href: "/app/galaxy", label: "galaxy", icon: Orbit },
  planets: { href: "/app/planets", label: "planets", icon: Globe2 },
  store: { href: "/app/planets", label: "store", icon: Store },
  leaderboard: { href: "/app/leaderboard", label: "leaderboard", icon: Medal },
  analytics: { href: "/app/analytics", label: "analytics", icon: ChartColumn },
  profile: { href: "/app/profile", label: "profile", icon: User },
  settings: { href: "/app/settings", label: "settings", icon: Settings },
  billing: { href: "/app/billing", label: "billing", icon: CreditCard },
} satisfies Record<string, NavItem>;

export type AccountType = "student" | "teacher" | "personal" | "parent";
/** Main menu: Focus first ("Start" opens the timer), then Home, Tasks with Galaxy and Store next to it, and Coach,
 *  plus one item for the account type. Everything else is one tap away under "More". */
function mainItems(type: AccountType): NavItem[] {
  const role = type === "student" ? [I.study] : type === "teacher" ? [I.classes] : type === "parent" ? [I.parent] : [];
  return [I.focus, I.home, I.tasks, I.galaxy, I.store, I.coach, ...role];
}
/** Secondary pages that a personal account rarely needs live under "More"; nothing is removed. */
function moreItems(type: AccountType): NavItem[] {
  if (type === "student") return [I.classes];
  if (type === "teacher") return [I.study];
  if (type === "parent") return [I.study, I.classes];
  return [I.study, I.classes];
}

/** Menu per account type. Every page stays reachable for everyone; only the order and grouping change.
 *  Profile, settings and subscription live in the account menu (avatar). Projects open from Tasks,
 *  the Planet Store from Store. */
export function navFor(type: AccountType): { group: string; items: NavItem[] }[] {
  return [
    { group: "", items: mainItems(type) },
    { group: "groupMore", items: [I.xp, I.analytics, I.challenges, I.leaderboard, ...moreItems(type)] },
  ];
}

export const NAV = navFor("personal");

/** Phone tab bar: five tabs and "More" (everything else, Store included, lives there). */
function mobileTabs(): NavItem[] {
  return [{ ...I.focus, label: "tabFocus" }, I.home, I.tasks, I.galaxy, { ...I.coach, label: "tabCoach" }];
}

type ShellProps = {
  children: ReactNode;
  /** Page language (en, az, ru); sets lang on the app root for screen readers and hyphenation. */
  locale?: string;
  user: { name: string; username: string; isAdmin: boolean; xp: number; streak: number; tier: string; level: number; levelName: string; levelProgress: number; unread: number; verified: boolean; demoHours?: number | null; accountType?: AccountType; guest?: boolean };
  avatar?: Record<string, unknown>;
  frame?: Record<string, unknown>;
  theme: { appearance: string; palette?: string; accent?: string; bg?: string; compact: boolean; confetti: boolean };
  focus?: FocusSession | null;
};

/** Pages grouped under one menu item light it up too. */
const ALSO: Record<string, string[]> = { "/app/study": ["/app/flashcards"], "/app/planets": ["/app/store"], "/app/tasks": ["/app/projects"], "/app/classes": ["/app/school"] };
const under = (path: string, href: string) => path === href || path.startsWith(href + "/");
const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : under(path, href) || (ALSO[href] ?? []).some((h) => under(path, h)));

export function AppShell({ children, user, avatar, frame, theme, focus, locale = "en" }: ShellProps) {
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const t = useTranslations("shell");
  const n = (k: string) => t(`nav.${k}`);
  useEffect(() => setMoreOpen(false), [path]);
  const nav = navFor(user.accountType ?? "personal");
  const tabs = mobileTabs();

  return (
    <div lang={locale} className="zapp relative min-h-dvh" style={{ ["--banner-h" as string]: user.verified && user.demoHours == null && !user.guest ? "0px" : "37px" }} data-theme={theme.appearance} data-palette={theme.palette} data-accent={theme.accent} data-bg={theme.bg} data-density={theme.compact ? "compact" : undefined}>
      <div className="zapp-bg" aria-hidden="true" />
      <HtmlLang lang={locale} />
      <RewardProvider confetti={theme.confetti} guest={user.guest}>
        <FocusWatcher initial={focus ?? null} />
        {/* Sidebar (desktop) */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-line bg-ink-900/80 backdrop-blur-xl lg:flex">
          <Link href="/app" className="flex h-16 items-center gap-2.5 px-5" aria-label={n("homeLink")}>
            <LogoMark size={30} />
            <span className="text-[14px] font-semibold tracking-[0.22em] text-fg">ZERLAY</span>
          </Link>
          <nav aria-label={n("appNav")} className="flex-1 overflow-y-auto px-3 pb-4">
            {nav.map((g) => (
              <div key={g.group || "main"} className="mt-5 first:mt-1">
                {g.group ? <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-subtle">{n(g.group)}</p> : null}
                <ul className="space-y-0.5">
                  {g.items.map(({ href, label, icon: Icon }) => {
                    const active = isActive(path, href);
                    return (
                      <li key={href}>
                        <Link href={href} aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-3 rounded-lg px-3 transition-colors ${g.group ? "py-1.5 text-[13px]" : "py-2 text-[14px]"} ${active ? "bg-violet/12 font-medium text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg"}`}>
                          <Icon className={`size-[18px] ${active ? "text-violet-3" : ""}`} strokeWidth={1.8} aria-hidden="true" />{n(label)}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {user.isAdmin ? (
              <div className="mt-4">
                <Link href="/admin" className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] text-muted hover:bg-fg/[0.05] hover:text-fg"><ShieldCheck className="size-[18px]" aria-hidden="true" />{n("admin")}</Link>
              </div>
            ) : null}
          </nav>
          <div className="border-t border-line p-3">
            <Link href="/app/profile" className="flex items-center gap-3 rounded-xl p-2 hover:bg-fg/[0.05]">
              <UserAvatar name={user.name} avatar={avatar} frame={frame} size={34} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate text-[13px] font-medium text-fg">{user.name} <TierBadge tier={user.tier} /></span>
                <span className="block truncate text-[11.5px] text-muted">{t("level", { level: user.level, name: user.levelName })}</span>
              </span>
            </Link>
          </div>
        </aside>

        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-ink-950/75 backdrop-blur-xl lg:pl-[248px]">
          <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 sm:px-6">
            <Link href="/app" className="mr-auto flex min-h-11 items-center gap-2 lg:hidden" aria-label={n("homeLink")}><LogoMark size={28} /><span className="text-[13px] font-semibold tracking-[0.2em]">ZERLAY</span></Link>
            <div className="mr-auto hidden min-w-0 items-center gap-3 lg:flex">
              <div className="w-44">
                <div className="flex justify-between text-[11px] text-muted"><span>{t("level", { level: user.level, name: user.levelName })}</span><span>{Math.round(user.levelProgress * 100)}%</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/[0.08]"><div className="h-full rounded-full bg-gradient-to-r from-violet-deep to-violet-2 transition-[width] duration-700" style={{ width: `${user.levelProgress * 100}%` }} /></div>
              </div>
            </div>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-fg/[0.03] px-3 text-[13px]" title={t("streakTitle")}>
              <Flame className={`size-4 ${user.streak ? "text-z-orange" : "text-subtle"}`} aria-hidden="true" /><span className="tabular-nums">{user.streak}</span><span className="sr-only">{t("streakSr")}</span>
            </span>
            <Link href="/app/xp" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-violet/30 bg-violet/10 px-3 text-[13px] font-medium text-violet-3" title={t("xpTitle")}>
              <Zap className="size-3.5" aria-hidden="true" /><span className="tabular-nums">{user.xp.toLocaleString()}</span> XP
            </Link>
            <LanguageSwitch locale={locale} label={n("language")} className="max-sm:hidden" />
            <NotificationBell unread={user.unread} />
            <UserMenu name={user.name} username={user.username} avatar={avatar} frame={frame} guest={user.guest} />
          </div>
          {user.guest ? (
            <div className="border-t border-line bg-violet/[0.08] px-4 py-2 text-center text-[12.5px] text-fg-2 lg:pl-[248px]" data-testid="guest-banner">
              <span className="max-sm:hidden">{t("guestLong")} </span><span className="sm:hidden">{t("guestShort")} </span><Link href="/signup" className="font-medium text-violet-3 underline underline-offset-2">{t("createAccount")}</Link>
            </div>
          ) : user.demoHours != null ? (
            <div className="border-t border-line bg-violet/[0.08] px-4 py-2 text-center text-[12.5px] text-fg-2 lg:pl-[248px]">
              <span className="max-sm:hidden">{t("demoLong", { hours: user.demoHours })} </span><span className="sm:hidden">{t("demoShort", { hours: user.demoHours })} </span><Link href="/signup" className="font-medium text-violet-3 underline underline-offset-2">{t("createAccount")}</Link>
            </div>
          ) : !user.verified ? (
            <div className="border-t border-line bg-z-orange/[0.07] px-4 py-2 text-center text-[12.5px] text-fg-2 lg:pl-[248px]">
              {t("verify")} <Link href="/app/settings#account" className="font-medium text-z-orange underline underline-offset-2">{t("verifyLink")}</Link>
            </div>
          ) : null}
        </header>

        <main id="main" className={`relative z-10 lg:pl-[248px]`}>
          <div className={`mx-auto max-w-[1240px] px-4 pb-44 pt-6 sm:px-6 lg:pb-28 ${theme.compact ? "[&_.rounded-2xl]:rounded-xl" : ""}`}>{children}</div>
        </main>

        <LaterBuddy />

        {/* Mobile tab bar */}
        <nav aria-label={n("appNav")} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink-900/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
          <ul className="grid grid-cols-6">
            {tabs.map(({ href, label, icon: Icon }) => {
              const active = isActive(path, href);
              return (
                <li key={href}>
                  <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-12 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-center text-[10.5px] leading-tight ${active ? "text-violet-3" : "text-muted"}`}>
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />{n(label)}
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} aria-controls="more-sheet" className="flex min-h-12 w-full flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10.5px] leading-tight text-muted">
                <Menu className="size-5" strokeWidth={1.8} aria-hidden="true" />{n("more")}
              </button>
            </li>
          </ul>
        </nav>

        {moreOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={n("more")}>
            <button type="button" aria-label={n("closeMenu")} className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} />
            <div id="more-sheet" className="absolute inset-x-0 bottom-0 max-h-[80dvh] animate-[pop-in_.2s_ease-out] overflow-y-auto rounded-t-3xl border-t border-line-strong bg-ink-900 p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[15px] font-semibold">{n("menu")}</p>
                <button type="button" onClick={() => setMoreOpen(false)} aria-label={n("close")} className="grid size-9 place-items-center rounded-full border border-line-strong"><X className="size-4" /></button>
              </div>
              <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2"><span className="text-[13px] text-fg-2">{n("language")}</span><LanguageSwitch locale={locale} label={n("language")} /></div>
              {nav.map((g, gi) => {
                const tabHrefs = new Set(tabs.map((x) => x.href));
                const items = [...g.items.filter((x) => !tabHrefs.has(x.href)), ...(gi === nav.length - 1 && user.isAdmin ? [{ href: "/admin", label: "admin", icon: ShieldCheck }] : [])] as NavItem[];
                if (!items.length) return null;
                return (
                  <section key={g.group || "main"} className="mt-3 first:mt-0" aria-label={g.group ? n(g.group) : n("menu")}>
                    {g.group ? <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-subtle">{n(g.group)}</p> : null}
                    <ul className="grid grid-cols-3 gap-2">
                      {items.map(({ href, label, icon: Icon }) => (
                        <li key={href}>
                          <Link href={href} className={`flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center text-[12px] ${isActive(path, href) ? "border-violet/40 bg-violet/10 text-fg" : "border-line text-fg-2"}`}>
                            <Icon className="size-5" aria-hidden="true" />{n(label)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
        ) : null}
      </RewardProvider>
    </div>
  );
}

function NotificationBell({ unread }: { unread: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[] | null>(null);
  const [count, setCount] = useState(unread);
  const [, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const t = useTranslations("shell.notif");
  const tl = useTranslations("levels");
  const lc = useLocale();
  const lvName = (n: number, name: string) => { const k = levelKey(n, name); return k ? tl(k.slice("levels.".length)) : name; };
  const tr = (s: string) => notificationText(s, lc, lvName);
  useEffect(() => setCount(unread), [unread]);

  useEffect(() => {
    if (!open) return;
    listNotifications(15).then((r) => setItems(r.ok ? r.data : []));
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const readAll = () => start(async () => { await markNotificationsRead(); setCount(0); setItems((i) => i?.map((n) => ({ ...n, read_at: n.read_at ?? "now" })) ?? null); });

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={t("aria", { count })}
        className="relative grid size-9 place-items-center rounded-full text-fg-2 hover:bg-fg/[0.06]">
        <Bell className="size-[18px]" aria-hidden="true" />
        {count ? <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-z-pink px-1 text-[9.5px] font-bold text-white">{count > 9 ? "9+" : count}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-24px))] animate-[pop-in_.18s_ease-out] overflow-hidden rounded-2xl border border-line-strong bg-ink-900 shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-[14px] font-semibold">{t("title")}</p>
            <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg"><CheckCheck className="size-3.5" />{t("markAll")}</button>
          </div>
          <ul className="max-h-[60dvh] overflow-y-auto">
            {items === null ? (
              <li className="space-y-2 p-4"><div className="skeleton h-10" /><div className="skeleton h-10" /></li>
            ) : items.length === 0 ? (
              <li className="px-4 py-10 text-center text-[13px] text-muted">{t("empty")}</li>
            ) : items.map((n) => (
              <li key={n.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => { setOpen(false); if (!n.read_at) { markNotificationsRead([n.id]); setCount((c) => Math.max(0, c - 1)); } if (n.link) router.push(n.link); }}
                  className="flex w-full gap-3 px-4 py-3 text-left hover:bg-fg/[0.04]">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-violet"}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-[13.5px] text-fg">{tr(n.title)}</span>
                    {n.body ? <span className="block text-[12.5px] text-muted">{tr(n.body)}</span> : null}
                    <span className="mt-0.5 block text-[11px] text-subtle">{fmtDateTime(n.created_at, undefined, lc)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link href="/app/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-[12.5px] text-violet-3 hover:bg-fg/[0.04]">{t("viewAll")}</Link>
        </div>
      ) : null}
    </div>
  );
}

function UserMenu({ name, username, avatar, frame, guest }: { name: string; username: string; avatar?: Record<string, unknown>; frame?: Record<string, unknown>; guest?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const t = useTranslations("shell");
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={t("account.aria")} className="rounded-full">
        <UserAvatar name={name} avatar={avatar} frame={frame} size={32} />
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-56 animate-[pop-in_.18s_ease-out] overflow-hidden rounded-2xl border border-line-strong bg-ink-900 py-1.5 shadow-2xl">
          <p className="truncate px-4 py-2 text-[13px] font-medium">{name}<span className="block text-[12px] font-normal text-muted">@{username}</span></p>
          <div className="my-1 border-t border-line" />
          {[["/app/profile", t("nav.profile")], ["/app/settings", t("nav.settings")], ["/app/billing", t("nav.billing")], ["/pricing", t("account.pricing")], ["/", t("account.website")]].map(([href, label]) => (
            <Link key={href} href={href} onClick={() => setOpen(false)} className="block px-4 py-2 text-[13.5px] text-fg-2 hover:bg-fg/[0.05] hover:text-fg">{label}</Link>
          ))}
          <div className="my-1 border-t border-line" />
          {guest ? (
            <Link href="/signup" onClick={() => setOpen(false)} className="block px-4 py-2 text-[13.5px] font-medium text-violet-3 hover:bg-fg/[0.05]">{t("createAccount")}</Link>
          ) : <form action={logout}>
            <button type="submit" className="flex w-full items-center gap-2 px-4 py-2 text-left text-[13.5px] text-fg-2 hover:bg-fg/[0.05] hover:text-fg"><LogOut className="size-4" />{t("account.signOut")}</button>
          </form>}
        </div>
      ) : null}
    </div>
  );
}
