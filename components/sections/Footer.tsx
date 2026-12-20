import { Mail } from "lucide-react";
import { Container } from "@/components/ui/Container";
import { Logo } from "@/components/ui/Logo";
import { ScrollLink } from "@/components/ui/ScrollLink";
import { InstagramIcon } from "@/components/ui/InstagramIcon";
import { LegalLink } from "@/components/legal/LegalLink";
import { getTranslations } from "next-intl/server";
import { nav, site } from "@/lib/site";
import { homePath } from "@/lib/i18n/landing";

/**
 * Site footer. The locale is passed explicitly (default English) so pages that do not localise yet,
 * such as the legal pages, stay static and English.
 */
export async function Footer({ homePage = true, locale = "en" }: { homePage?: boolean; locale?: string }) {
  const t = await getTranslations({ locale, namespace: "land.footer" });
  const tn = await getTranslations({ locale, namespace: "land.nav" });
  const ta = await getTranslations({ locale, namespace: "auth" });
  const home = homePath(locale);
  return (
    <footer className="border-t border-line pt-16 pb-10">
      <Container>
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-xs">
            <Logo homePage={homePage} href={home} label={homePage ? tn("top") : tn("homeLink")} />
            <p className="mt-4 text-[14px] leading-relaxed text-muted">
              {t("blurb")}
            </p>
            <p className="mt-3 font-mono text-[12px] text-subtle">{t("slogan")}</p>
          </div>

          <nav aria-label={t("label")}>
            <h2 className="text-[13px] font-medium text-fg-2">{t("explore")}</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-muted">
              {nav.map((n) => (
                <li key={n.id}><ScrollLink to={n.id} home={home} className="transition hover:text-fg">{tn(n.key)}</ScrollLink></li>
              ))}
              <li><ScrollLink to="early-access" home={home} className="transition hover:text-fg">{t("getStarted")}</ScrollLink></li>
            </ul>
          </nav>

          <nav aria-label={t("product")}>
            <h2 className="text-[13px] font-medium text-fg-2">{t("product")}</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-muted">
              <li><a href={`/pricing?lang=${locale}`} className="transition hover:text-fg">{tn("pricing")}</a></li>
              <li><a href="/demo" className="transition hover:text-fg">{ta("demoMeta")}</a></li>
              <li><a href="/signup" className="transition hover:text-fg">{ta("signupT")}</a></li>
              <li><a href="/login" className="transition hover:text-fg">{tn("signIn")}</a></li>
            </ul>
          </nav>

          <div>
            <h2 className="text-[13px] font-medium text-fg-2">{t("contact")}</h2>
            <ul className="mt-4 space-y-2.5 text-[14px] text-muted">
              <li><a href={`mailto:${site.email}`} className="inline-flex items-center gap-2 transition hover:text-fg"><Mail className="size-4" aria-hidden="true" />{site.email}</a></li>
              <li><a href={site.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 transition hover:text-fg"><InstagramIcon className="size-4" />{site.instagramHandle}</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col-reverse items-start justify-between gap-4 border-t border-line pt-6 text-[13px] text-subtle sm:flex-row sm:items-center">
          <p>{t("rights", { year: new Date().getFullYear() })}</p>
          <ul className="flex gap-5">
            <li><LegalLink doc="privacy" className="transition hover:text-fg-2">{t("privacy")}</LegalLink></li>
            <li><LegalLink doc="terms" className="transition hover:text-fg-2">{t("terms")}</LegalLink></li>
          </ul>
          {locale !== "en" ? <p>{t("legalNote")}</p> : null}
        </div>
      </Container>
    </footer>
  );
}
