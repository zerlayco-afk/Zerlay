import { NextResponse, type NextRequest } from "next/server";

/**
 * The landing page has one URL per language: / (English), /ru and /az. Its server components read the
 * language from next-intl's request config, which otherwise falls back to the cookie or the browser's
 * Accept-Language and mixed languages on one page. This pins the language to the URL for these three
 * paths only. The header is always overwritten, so a client cannot choose it.
 */
const LANDING: Record<string, string> = { "/": "en", "/ru": "ru", "/az": "az" };

const LANGS = new Set(["en", "ru", "az"]);

// The public address. The same app also answers on its *.onrender.com address; pages there move here for
// good (301) so search engines index one copy. API routes stay reachable there (health checks, webhooks).
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "";

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const host = (req.headers.get("host") || "").toLowerCase();
  if (SITE && host.endsWith(".onrender.com") && !path.startsWith("/api/") && (req.method === "GET" || req.method === "HEAD")) {
    const to = new URL(path + req.nextUrl.search, SITE);
    if (to.host !== host) return NextResponse.redirect(to, 301);
  }
  // The landing links to /demo?lang=<page language> and /pricing?lang=<page language>. These follow the page the visitor came from,
  // not an older cookie or the browser language, and the cookie is updated so the demo account and the
  // tour (/demo/tour reads it too) stay in that language.
  if (path === "/demo" || path === "/demo/tour" || path === "/pricing") {
    const lang = req.nextUrl.searchParams.get("lang");
    if (!lang || !LANGS.has(lang)) return NextResponse.next();
    const headers = new Headers(req.headers);
    headers.set("X-NEXT-INTL-LOCALE", lang);
    const res = NextResponse.next({ request: { headers } });
    res.cookies.set("NEXT_LOCALE", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  }
  const locale = LANDING[path];
  if (!locale) return NextResponse.next();
  const headers = new Headers(req.headers);
  headers.set("X-NEXT-INTL-LOCALE", locale);
  return NextResponse.next({ request: { headers } });
}

// Every page (for the redirect above), but not build files or images.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|js|css|woff2?)$).*)"] };
