import { NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { pdfText, PdfError, PDF_MAX_BYTES } from "@/lib/server/pdf";
import { translateError } from "@/lib/i18n/errors";
import { getEntitlements } from "@/lib/server/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST a PDF (multipart field "file"); returns its text for the tests, notes and card forms.
 * Signed-in users only, same-origin only, rate limited. Nothing is stored.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const say = (msg: string, status: number) => NextResponse.json({ ok: false, error: translateError(msg, user.locale) }, { status });
  const origin = req.headers.get("origin"), host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return say("Invalid request.", 403);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > PDF_MAX_BYTES + 64 * 1024) return say("PDFs can be up to 10 MB.", 413);
  if (!(await getEntitlements(user.id)).has("doc_tests")) return say("Reading PDFs is part of the Gold plan. You can upgrade on the Subscription page.", 403);
  if (!(await rateLimit(`pdf:${user.id}`, 10, 600))) return say("Too many uploads. Try again in a few minutes.", 429);
  let file: FormDataEntryValue | null;
  try { file = (await req.formData()).get("file"); } catch { return say("Invalid request.", 400); }
  if (!file || typeof file === "string") return say("Choose a PDF file.", 400);
  if (file.size > PDF_MAX_BYTES) return say("PDFs can be up to 10 MB.", 413);
  try {
    const r = await pdfText(new Uint8Array(await file.arrayBuffer()));
    return NextResponse.json({ ok: true, ...r, name: file.name.slice(0, 120) });
  } catch (e) {
    if (e instanceof PdfError) return say(e.message, 422);
    console.error("[pdf]", (e as Error).message);
    return say("Couldn’t read this PDF. It may be damaged or password-protected.", 422);
  }
}
