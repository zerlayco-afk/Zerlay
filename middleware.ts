import { NextResponse, type NextRequest } from "next/server";

/**
 * The landing page has one URL per language: / (English), /ru and /az. Its server components read the
 * language from next-intl's request config, which otherwise falls back to the cookie or the browser's
 * Accept-Language and mixed languages on one page. This pins the language to the URL for these three
 * paths only. The header is always overwritten, so a client cannot choose it.
 */
const LANDING: Record<string, string> = { "/": "en", "/ru": "ru", "/az": "az" };

const LANGS = new Set(["en", "ru", "az"]);

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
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

export const config = { matcher: ["/", "/ru", "/az", "/demo", "/demo/tour", "/pricing"] };
