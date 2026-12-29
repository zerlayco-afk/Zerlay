import Link from "next/link";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { LogoMark } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { HtmlLang } from "@/components/HtmlLang";

export async function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const [t, locale, messages] = await Promise.all([getTranslations("auth"), getLocale(), getMessages()]);
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth: messages.auth }}>
      <HtmlLang lang={locale} />
      <main id="main" lang={locale} className="zapp relative grid min-h-dvh justify-items-center px-4 pb-12 pt-[clamp(48px,14vh,140px)]" data-theme="site">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(50%_60%_at_50%_0%,rgba(159,178,211,0.25),transparent)]" />
        <div className="absolute right-4 top-4 flex items-center gap-2">
          <LanguageSwitch locale={locale} label={t("lang")} />
          <ThemeToggle />
        </div>
        <div className="relative w-full max-w-[400px]">
          <Link href="/" className="mx-auto mb-8 flex w-fit items-center gap-2.5" aria-label={t("home")}>
            <LogoMark size={36} /><span className="text-[15px] font-semibold tracking-[0.22em]">ZERLAY</span>
          </Link>
          <div className="rounded-3xl border border-line-strong bg-ink-900/90 p-6 shadow-2xl backdrop-blur sm:p-8">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {subtitle ? <p className="mt-1.5 text-[14px] text-muted">{subtitle}</p> : null}
            <div className="mt-6">{children}</div>
          </div>
          {footer ? <div className="mt-6 text-center text-[13.5px] text-muted [&_a]:inline-flex [&_a]:min-h-8 [&_a]:items-center">{footer}</div> : null}
          <p className="mt-6 text-center text-[12px] text-subtle">{t("tagline")}</p>
        </div>
      </main>
    </NextIntlClientProvider>
  );
}
