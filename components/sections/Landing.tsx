import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { Navbar } from "@/components/sections/Navbar";
import { Hero } from "@/components/sections/Hero";
import { Problem } from "@/components/sections/Problem";
import { Solution } from "@/components/sections/Solution";
import { Features } from "@/components/sections/Features";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { AssistantDemo } from "@/components/sections/AssistantDemo";
import { ProgressSection } from "@/components/sections/ProgressSection";
import { GetStarted } from "@/components/sections/GetStarted";
import { About } from "@/components/sections/About";
import { FAQ } from "@/components/sections/FAQ";
import { Footer } from "@/components/sections/Footer";
import { LegalModal } from "@/components/legal/LegalModal";
import { FAQ_KEYS } from "@/lib/faq";
import { site } from "@/lib/site";
import { homePath, LANDING_ALTERNATES, type LandingLocale } from "@/lib/i18n/landing";
import en from "@/messages/en.json";
import ru from "@/messages/ru.json";
import az from "@/messages/az.json";
import { HtmlLang } from "@/components/HtmlLang";

const LAND = { en: en.land, ru: ru.land, az: az.land } as const;

/** Title, description, canonical URL and hreflang links for one language of the landing page. */
const SHARE_ALT = "ZERLAY: Stop procrastinating. Start executing."; // the image text is English

export function landingMetadata(locale: LandingLocale): Metadata {
  const m = LAND[locale].meta;
  const path = homePath(locale);
  // English uses the site-wide title and texts. They are set here too, because a page-level key set to
  // undefined would blank out the layout's value (that left / with no <title> or description).
  const en = locale === "en";
  const title = en ? site.title : m.title, desc = en ? site.description : m.desc;
  return {
    title: { absolute: title },
    description: desc,
    alternates: { canonical: path, languages: { ...LANDING_ALTERNATES } },
    // The share image lives at the root route; /ru and /az are their own segments, so name it explicitly.
    openGraph: { type: "website", url: path, siteName: site.name, title, description: desc, locale, images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: SHARE_ALT }] },
    twitter: { card: "summary_large_image", title, description: desc, images: [{ url: "/twitter-image", alt: SHARE_ALT }] },
  };
}

/**
 * The public landing page in one language. The page that renders it calls setRequestLocale first,
 * so server sections read this language and the page stays static. Client sections get only the
 * landing texts.
 */
export function Landing({ locale }: { locale: LandingLocale }) {
  const land = LAND[locale];
  const jsonLd = [
    // WebSite gives Google the site name for results; the logo must be a raster image (apple-icon is a 180px PNG).
    { "@context": "https://schema.org", "@type": "WebSite", name: site.name, alternateName: ["Zerlay", new URL(site.url).host], url: `${site.url}/` },
    { "@context": "https://schema.org", "@type": "Organization", name: site.name, alternateName: "Zerlay", url: site.url, logo: `${site.url}/apple-icon`, email: site.email, sameAs: [site.instagram] },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: locale,
      mainEntity: FAQ_KEYS.map((k) => ({
        "@type": "Question",
        name: land.faq[k].q,
        acceptedAnswer: { "@type": "Answer", text: land.faq[k].a.replace("{email}", site.email) },
      })),
    },
  ];
  return (
    <NextIntlClientProvider locale={locale} messages={{ land }}>
      <HtmlLang lang={locale} />
      <div lang={locale}>
        <Navbar />
        <main id="main">
          <Hero />
          <Problem />
          <Solution />
          <Features />
          <HowItWorks />
          <AssistantDemo />
          <ProgressSection />
          <GetStarted />
          <About />
          <FAQ />
        </main>
        <Footer locale={locale} />
      </div>
      {/* Privacy Policy and Terms are English only, so the dialog sits outside the translated area. */}
      <LegalModal />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </NextIntlClientProvider>
  );
}
