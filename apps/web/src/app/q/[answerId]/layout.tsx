import type { Metadata } from "next";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://que-fm-api.vercel.app/api/v1";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ answerId: string }>;
}): Promise<Metadata> {
  const { answerId } = await params;
  const fallbackTitle = "Q&A on Que.fm";
  const fallbackDesc =
    "Read and listen to anonymous Q&As and 15-second voice replies on Que.fm.";

  try {
    const res = await fetch(
      `${API_BASE}/answers/${encodeURIComponent(answerId)}`,
      { next: { revalidate: 60 } }
    );
    if (!res.ok) {
      return { title: fallbackTitle, description: fallbackDesc };
    }
    const card = (await res.json()) as {
      question_body?: string;
      text_body?: string | null;
      audio_url?: string | null;
      author?: {
        username?: string;
        display_name?: string;
        is_verified?: boolean;
      };
    };

    const username = card.author?.username || "quefm";
    const displayName = card.author?.display_name || `@${username}`;
    const qText = (card.question_body || "Anonymous Question").slice(0, 100);
    const aText =
      card.text_body?.trim().slice(0, 130) ||
      (card.audio_url
        ? "15-second voice reply on Que.fm"
        : `Answered by ${displayName}`);

    const title = `"${qText}" — @${username} on Que.fm`;
    const ogParams = new URLSearchParams({
      username,
      title: qText,
      subtitle: aText,
      verified: card.author?.is_verified ? "1" : "0",
    });
    const ogImageUrl = `https://que-fm.vercel.app/api/og?${ogParams.toString()}`;

    return {
      title,
      description: aText,
      openGraph: {
        title,
        description: aText,
        type: "article",
        images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description: aText,
        images: [ogImageUrl],
      },
    };
  } catch {
    return { title: fallbackTitle, description: fallbackDesc };
  }
}

export default function SingleQuestionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
