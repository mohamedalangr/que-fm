import type { Metadata } from "next";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://que-fm-api.vercel.app/api/v1";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const clean = (username || "").replace(/^@/, "");
  const fallbackTitle = `Ask @${clean} anonymously on Que.fm`;
  const fallbackDesc = `Send @${clean} an anonymous question or voice prompt on Que.fm.`;

  try {
    const res = await fetch(
      `${API_BASE}/users/${encodeURIComponent(clean)}`,
      { next: { revalidate: 60 } }
    );
    if (!res.ok) {
      return { title: fallbackTitle, description: fallbackDesc };
    }
    const user = (await res.json()) as {
      display_name?: string;
      username?: string;
      bio?: string | null;
      avatar_url?: string | null;
      is_verified?: boolean;
    };
    const handle = user.username || clean;
    const displayName = user.display_name || `@${handle}`;
    const title = `Ask ${displayName} (@${handle}) on Que.fm`;
    const description =
      user.bio?.trim() ||
      `Ask ${displayName} anything anonymously. Replies with text, photos, or 15s voice notes.`;
    const ogParams = new URLSearchParams({
      username: handle,
      title: `Ask ${displayName} anything`,
      subtitle: description,
      verified: user.is_verified ? "1" : "0",
    });
    const ogImageUrl = `https://que-fm.vercel.app/api/og?${ogParams.toString()}`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "profile",
        images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [ogImageUrl],
      },
    };
  } catch {
    return { title: fallbackTitle, description: fallbackDesc };
  }
}

export default function UserProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
