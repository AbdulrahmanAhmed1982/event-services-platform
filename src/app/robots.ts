import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return {
    // Portals, APIs and sign-in flows are private; only the public site is indexable.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/ar/app", "/en/app", "/ar/login", "/en/login", "/ar/recover", "/en/recover"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
