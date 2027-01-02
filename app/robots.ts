import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** The portal is private: keep crawlers on the public pages only. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        // Raw paper files, kept out of search already: a crawler fetching them only spends Vercel's monthly data.
        "/papers/",
        "/dashboard",
        "/assignments",
        "/classes",
        "/recordings",
        "/tests",
        "/groundwork",
        "/progress",
        "/notes",
        "/notifications",
        "/plan",
        "/settings",
        "/study",
        "/topics",
        "/more",
        "/test/",
        "/results/",
        "/board-lab",
        "/teach",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
