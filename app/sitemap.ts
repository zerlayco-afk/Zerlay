import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    ...(["/", "/ru", "/az"] as const).map((path) => ({
      url: `${site.url}${path === "/" ? "/" : path}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: path === "/" ? 1 : 0.9,
      alternates: { languages: { en: `${site.url}/`, ru: `${site.url}/ru`, az: `${site.url}/az`, "x-default": `${site.url}/` } },
    })),
    { url: `${site.url}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/demo`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/signup`, lastModified: now, changeFrequency: "yearly", priority: 0.5 },
    { url: `${site.url}/login`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${site.url}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${site.url}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
