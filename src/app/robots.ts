import type { MetadataRoute } from "next";

const SITE = "https://tripsplit-six-gilt.vercel.app";

/** Everything is open to crawlers and agents (trip data is still protected by Firestore rules), except the AI endpoint. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
