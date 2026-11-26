import type { Metadata } from "next";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const resolved = await params;
  const rawUsername = (resolved?.username || "layla").replace(/^@/, "");

  try {
    const res = await fetch(
      `${API_BASE_URL}/users/${encodeURIComponent(rawUsername)}`,
      { next: { revalidate: 15 } }
    );
    if (res.ok) {
      const user = await res.json();
      const title = `Ask ${user.display_name} (@${user.username}) anonymously on Voxa.fm`;
      const description =
        user.bio ||
        `Send @${user.username} an anonymous question on Voxa.fm — reply with text, photo, or a 15-second voice note!`;
      return {
        title,
        description,
        openGraph: {
          title,
          description,
          type: "profile",
          siteName: "Voxa.fm",
        },
        twitter: {
          card: "summary_large_image",
          title,
          description,
        },
      };
    }
  } catch {
    // fallback if backend is offline during static generation
  }

  return {
    title: `Ask @${rawUsername} anonymously on Voxa.fm`,
    description: `Drop an anonymous question for @${rawUsername} on Voxa.fm — text, photo, and 15-second voice replies.`,
  };
}

export default function UserProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
