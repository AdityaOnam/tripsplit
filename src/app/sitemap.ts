import type { MetadataRoute } from "next";

const SITE = "https://tripsplit-six-gilt.vercel.app";

/** Only the public pages: trips are private to their members. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/new`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/join`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE}/llms.txt`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
