import type { NextConfig } from "next";

// PREVIEW_EXPORT=1 produces a static export (used only for the hosted preview, which has no server).
const isExport = process.env.PREVIEW_EXPORT === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(isExport ? { output: "export", images: { unoptimized: true } } : {}),
  // The interactive demo is a static page in public/demo; serve it at /demo.
  ...(isExport ? {} : { async rewrites() { return [{ source: "/demo", destination: "/demo/index.html" }]; } }),
};

export default nextConfig;
