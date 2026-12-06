import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// PREVIEW_EXPORT=1 produces a static export (used only for the hosted preview, which has no server).
const isExport = process.env.PREVIEW_EXPORT === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(isExport ? { output: "export", images: { unoptimized: true } } : {}),
};

// Languages (en, az, ru): see i18n/request.ts and messages/*.json.
export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
