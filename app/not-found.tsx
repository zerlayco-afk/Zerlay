import { getLocale, getTranslations } from "next-intl/server";
import { LogoMark } from "@/components/ui/Logo";
import { homePath } from "@/lib/i18n/landing";

/** 404 in the visitor's language (account setting, language cookie or browser language). */
export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations("land.nf");
  return (
    <main id="main" lang={locale} className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <div className="mx-auto w-fit"><LogoMark size={56} /></div>
        <p className="mt-8 font-mono text-sm text-violet-3">404</p>
        <h1 className="mt-2 text-3xl font-semibold">{t("title")}</h1>
        <p className="mt-3 text-muted">{t("sub")}</p>
        <a href={homePath(locale)} className="mt-8 inline-flex h-11 items-center rounded-full bg-fg px-5 text-sm font-medium text-ink-950 transition hover:bg-fg/90">{t("home")}</a>
      </div>
    </main>
  );
}
