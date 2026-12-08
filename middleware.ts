import { NextResponse, type NextRequest } from "next/server";

/**
 * The landing page has one URL per language: / (English), /ru and /az. Its server components read the
 * language from next-intl's request config, which otherwise falls back to the cookie or the browser's
 * Accept-Language and mixed languages on one page. This pins the language to the URL for these three
 * paths only. The header is always overwritten, so a client cannot choose it.
 */
const LANDING: Record<string, string> = { "/": "en", "/ru": "ru", "/az": "az" };

export function middleware(req: NextRequest) {
  const locale = LANDING[req.nextUrl.pathname];
  if (!locale) return NextResponse.next();
  const headers = new Headers(req.headers);
  headers.set("X-NEXT-INTL-LOCALE", locale);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/", "/ru", "/az"] };
