import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter_Tight, Geist_Mono } from "next/font/google";
import { site } from "@/lib/site";
import { RevealObserver } from "@/components/ui/RevealObserver";
import "./globals.css";

// Headings: Bricolage Grotesque (Latin + Latin Extended, incl. Azerbaijani ə ı ğ ş). It has no Cyrillic,
// so Cyrillic headings fall back to Inter Tight, which covers Latin, Latin Extended and Cyrillic.
const display = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-bricolage", display: "swap" });
const sans = Inter_Tight({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"], variable: "--font-sans-text", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: "%s | ZERLAY" },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "AI productivity assistant",
    "student productivity app",
    "procrastination management",
    "smart task planner",
    "AI study planner",
    "focus and productivity",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: site.name,
    title: site.title,
    description: site.description,
    locale: "en",
  },
  twitter: { card: "summary_large_image", title: site.title, description: site.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0f0c0a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Enables scroll-reveal styles only when JavaScript runs, so content is never hidden without it. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-ink-950"
        >
          Skip to content
        </a>
        {children}
        <RevealObserver />
      </body>
    </html>
  );
}
