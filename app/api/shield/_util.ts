import { NextResponse } from "next/server";

/** Device API answers are never cached and carry no cookies. */
export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
