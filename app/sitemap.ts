import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/leaderboard", "/sinyal"].map((p) => ({ url: SITE_URL + p, changeFrequency: "hourly", priority: p ? 0.8 : 1 }));
}
