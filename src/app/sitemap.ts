import type { MetadataRoute } from "next";
import { CONTENT_UPDATED, SITE_URL } from "@/lib/site";

/**
 * Every tool is the same bench reached with a different ?intent=, so there are
 * only two URLs here however many doors the landing page grows.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: CONTENT_UPDATED, changeFrequency: "monthly", priority: 1 },
    {
      url: `${SITE_URL}/workbench`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}
