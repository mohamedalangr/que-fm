import type { MetadataRoute } from "next";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
  "https://que-fm.vercel.app";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "https://que-fm-api.vercel.app/api/v1";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_URL}/wall`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/policies`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/login`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/signup`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];

  try {
    const res = await fetch(`${API_BASE}/users/discover`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return staticRoutes;

    const creators = (await res.json()) as Array<{ username?: string }>;
    const creatorRoutes: MetadataRoute.Sitemap = creators
      .filter((c) => typeof c.username === "string" && c.username.trim().length > 0)
      .slice(0, 250)
      .map((c) => ({
        url: `${SITE_URL}/u/${encodeURIComponent(c.username!.trim())}`,
        lastModified: now,
        changeFrequency: "daily" as const,
        priority: 0.8,
      }));

    return [...staticRoutes, ...creatorRoutes];
  } catch {
    return staticRoutes;
  }
}
