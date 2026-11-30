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
    };
    const displayName = user.display_name || `@${clean}`;
    const title = `Ask ${displayName} (@${user.username || clean}) on Que.fm`;
    const description =
      user.bio?.trim() ||
      `Ask ${displayName} anything anonymously. Replies with text, photos, or 15s voice notes.`;
    const images = user.avatar_url ? [user.avatar_url] : undefined;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "profile",
        images,
      },
      twitter: {
        card: "summary",
        title,
        description,
        images,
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
