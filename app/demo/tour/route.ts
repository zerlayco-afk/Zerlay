import { demoTourHtml } from "@/lib/demo-assets";

// The interactive demo is a self-contained HTML page (public/demo/index.html), rendered at build time.
// Its scripts, fonts and pictures are served under content-hashed names with a one-year cache;
// the HTML itself stays short-cached so a new deploy is picked up within minutes.
export const dynamic = "force-static";

export async function GET() {
  return new Response(demoTourHtml(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
