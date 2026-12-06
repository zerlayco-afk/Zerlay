import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

/**
 * Content-hashed copies of the demo tour's files (public/demo), served from /demo/a/<name>.<hash>.<ext>
 * with a one-year immutable cache. Everything is computed at build time (the routes are force-static),
 * so a changed file gets a new name and the short-cached tour HTML points to it.
 */
const DIR = join(process.cwd(), "public", "demo");
const TYPES: Record<string, string> = {
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  woff2: "font/woff2",
  webp: "image/webp",
};

export type DemoAsset = { src: string; file: string; url: string; type: string; body: Buffer };

const hashed = (src: string, body: Buffer) => {
  const base = src.split("/").pop()!;
  const dot = base.lastIndexOf(".");
  const h = createHash("sha256").update(body).digest("hex").slice(0, 10);
  const file = `${base.slice(0, dot)}.${h}${base.slice(dot)}`;
  return { file, url: `/demo/a/${file}`, type: TYPES[base.slice(dot + 1)] ?? "application/octet-stream" };
};

let cache: Map<string, DemoAsset> | null = null;

/** Map from the source path (as the tour references it, e.g. "/demo/gx.js") to its hashed asset. */
export function demoAssets(): Map<string, DemoAsset> {
  if (cache) return cache;
  const out = new Map<string, DemoAsset>();
  const add = (src: string, body: Buffer) => out.set(`/demo/${src}`, { src, body, ...hashed(src, body) });
  // Fonts first: fonts.css is rewritten to their hashed names, so its own hash covers them.
  const fonts = readdirSync(join(DIR, "fonts")).filter((f) => f.endsWith(".woff2"));
  for (const f of fonts) add(`fonts/${f}`, readFileSync(join(DIR, "fonts", f)));
  let css = readFileSync(join(DIR, "fonts", "fonts.css"), "utf8");
  for (const f of fonts) css = css.replaceAll(`url(./${f})`, `url(${out.get(`/demo/fonts/${f}`)!.url})`);
  add("fonts/fonts.css", Buffer.from(css));
  for (const f of ["gx.js", "i18n.js", "i18n-ru.js", "i18n-az.js", "gx-asleep.webp", "gx-awake.webp"]) add(f, readFileSync(join(DIR, f)));
  cache = out;
  return out;
}

/** The tour HTML with every asset reference pointing to its hashed URL. */
export function demoTourHtml(): string {
  let html = readFileSync(join(DIR, "index.html"), "utf8");
  for (const [src, a] of demoAssets()) html = html.replaceAll(`"${src}"`, `"${a.url}"`);
  return html;
}
