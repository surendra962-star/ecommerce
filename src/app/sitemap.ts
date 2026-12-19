import type { MetadataRoute } from "next";
import { getCanonicalBaseUrl } from "@/modules/content/seo";
import { collections, getPublishedProducts } from "@/modules/catalog/data";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getCanonicalBaseUrl();
  const staticRoutes = ["", "/shop", "/collections", "/search", "/about", "/journal", "/shipping", "/contact", "/privacy", "/terms"];
  const routes: MetadataRoute.Sitemap = staticRoutes.map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));

  for (const collection of collections) {
    routes.push({
      url: `${base}/collections/${collection.slug}`,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }
  for (const product of getPublishedProducts()) {
    routes.push({
      url: `${base}/products/${product.slug}`,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }
  return routes;
}
