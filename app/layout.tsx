import type { Metadata, Viewport } from "next";
import { Geologica, Inter_Tight, Geist_Mono } from "next/font/google";
import { site } from "@/lib/site";
import { RevealObserver } from "@/components/ui/RevealObserver";
import "./globals.css";

// Headings: Geologica; body: Inter Tight. Both cover Latin, Latin Extended (all Azerbaijani letters, incl. ə Ə ı İ)
// and Cyrillic — checked with a render test, see docs/DESIGN.md.
const display = Geologica({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"], variable: "--font-heading", display: "swap" });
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
  // Google Search Console ownership check (meta-tag method). Set GOOGLE_SITE_VERIFICATION in Render if needed.
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6fb" },
    { media: "(prefers-color-scheme: dark)", color: "#05060b" },
  ],
  colorScheme: "dark light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Enables scroll-reveal styles only when JavaScript runs, so content is never hidden without it. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {/* Applies the visitor's saved light/dark choice before the first paint (no flash). Without one, CSS follows the system. */}
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('zerlay-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-fg focus:px-4 focus:py-2 focus:text-ink-950"
        >
          Skip to content
        </a>
        {children}
        <RevealObserver />
      </body>
    </html>
  );
}
