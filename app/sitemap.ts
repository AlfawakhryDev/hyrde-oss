import { MetadataRoute } from "next";

// Bump when the public pages change; never new Date(), which tells search
// engines every URL changed on every fetch.
const SITE_REV = new Date("2026-11-22");

// One public page while the new positioning settles. Retired marketplace URLs
// 301 home (next.config.ts) and are deliberately absent.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://hyrde.net", lastModified: SITE_REV, priority: 1.0 }];
}
