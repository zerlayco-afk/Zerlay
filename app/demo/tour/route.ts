import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The interactive demo is a self-contained HTML page (public/demo/index.html), rendered at build time.
export const dynamic = "force-static";

export async function GET() {
  const html = await readFile(join(process.cwd(), "public", "demo", "index.html"), "utf8");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
