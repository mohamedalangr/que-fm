import type { MetadataRoute } from "next";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
  "https://que-fm.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/wall", "/u/", "/policies"],
        disallow: ["/ctrl-admin", "/inbox", "/settings", "/following"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
