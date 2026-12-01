"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QACardItem } from "@voxa/shared";
import { ArrowLeft, MessageCircleQuestion } from "lucide-react";
import { voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://que-fm-api.vercel.app/api/v1";

export default function SingleQuestionPage() {
  const params = useParams<{ answerId: string }>();
  const answerId = params?.answerId || "";
  const { lang } = useVoxaLang();
  const [card, setCard] = useState<QACardItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storyItem, setStoryItem] = useState<QACardItem | null>(null);

  useEffect(() => {
    if (!answerId) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`${API_BASE}/answers/${encodeURIComponent(answerId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Q&A card not found.");
        return (await res.json()) as QACardItem;
      })
      .then((data) => {
        if (active) setCard(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load this Q&A."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [answerId]);

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/wall"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#FF5A36] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === "ar" ? "العودة إلى الحائط" : "Back to Wall"}</span>
        </Link>
      </div>

      {loading ? (
        <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : error || !card ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3 shadow-sm">
          <p className="text-sm font-bold text-slate-800">
            {error || "This Q&A card could not be found."}
          </p>
          <Link
            href="/wall"
            className="inline-flex items-center justify-center rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-semibold text-white hover:bg-[#e94d2b] transition"
          >
            Explore Wall
          </Link>
        </div>
      ) : (
        <>
          <QACard
            item={card}
            onOpenStoryModal={(c) => setStoryItem(c)}
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {lang === "ar"
                  ? `اسأل @${card.author.username} سؤالاً مجهولاً`
                  : `Ask @${card.author.username} a question`}
              </div>
              <div className="text-[11px] text-slate-500">
                {lang === "ar"
                  ? "احصل على رد نصي أو صوتي خلال ثوانٍ"
                  : "Get a text or 15-second voice reply"}
              </div>
            </div>
            <Link
              href={`/@${card.author.username}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e94d2b] transition shrink-0"
            >
              <MessageCircleQuestion className="h-3.5 w-3.5" />
              <span>
                {lang === "ar"
                  ? `اسأل @${card.author.username}`
                  : `Ask @${card.author.username} →`}
              </span>
            </Link>
          </div>
        </>
      )}

      {storyItem && (
        <StoryCardModal card={storyItem} onClose={() => setStoryItem(null)} />
      )}
    </div>
  );
}
