import { demoAssets } from "@/lib/demo-assets";

// Hashed demo tour files (see lib/demo-assets.ts). Built once; the name changes whenever the content does.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...demoAssets().values()].map((a) => ({ file: a.file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const asset = [...demoAssets().values()].find((a) => a.file === file);
  if (!asset) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(asset.body), {
    headers: { "content-type": asset.type, "cache-control": "public, max-age=31536000, immutable" },
  });
}
