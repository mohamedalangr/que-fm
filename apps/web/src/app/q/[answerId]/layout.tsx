import type { Metadata } from "next";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ answerId: string }>;
}): Promise<Metadata> {
  const resolved = await params;
  const answerId = resolved?.answerId || "";

  try {
    const res = await fetch(
      `${API_BASE_URL}/answers/${encodeURIComponent(answerId)}`,
      { next: { revalidate: 15 } }
    );
    if (res.ok) {
      const card = await res.json();
      const title = `"${card.question_body}" — @${card.author?.username} on Voxa.fm`;
      const description =
        card.text_body ||
        (card.audio_url
          ? `🎙️ Listen to @${card.author?.username}'s 15-second voice reply on Voxa.fm!`
          : `Read @${card.author?.username}'s reply on Voxa.fm.`);
      return {
        title,
        description,
        openGraph: {
          title,
          description,
          type: "article",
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
    // fallback if backend is unreachable during static build
  }

  return {
    title: "Q&A Card on Voxa.fm",
    description:
      "Ask anything anonymously or openly. Reply with text, photos, or a 15-second voice note.",
  };
}

export default function QAPermalinkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
