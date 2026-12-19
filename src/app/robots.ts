import type { MetadataRoute } from "next";
import { getCanonicalBaseUrl } from "@/modules/content/seo";

export default function robots(): MetadataRoute.Robots {
  const base = getCanonicalBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/account/", "/admin/", "/cart/", "/checkout/", "/search"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
