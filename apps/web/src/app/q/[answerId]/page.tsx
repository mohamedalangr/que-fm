"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QACardItem } from "@voxa/shared";
import { ArrowLeft, Check, Copy, MessageCircleQuestion } from "lucide-react";
import { voxaApi } from "@/lib/api";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { AskComposerModal } from "@/components/AskComposerModal";

export default function QAPermalinkPage() {
  const params = useParams<{ answerId: string }>();
  const answerId = params?.answerId || "";

  const [card, setCard] = useState<QACardItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [storyCard, setStoryCard] = useState<QACardItem | null>(null);
  const [askOpen, setAskOpen] = useState(false);

  useEffect(() => {
    if (!answerId) return;
    setLoading(true);
    voxaApi
      .getAnswerById(answerId)
      .then((data) => {
        setCard(data);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Q&A card not found.");
      })
      .finally(() => setLoading(false));
  }, [answerId]);

  const handleCopyPermalink = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !card) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <h1 className="text-xl font-black text-slate-900">
          Q&amp;A Card Not Found
        </h1>
        <p className="text-xs text-slate-500">
          {error || "This Q&A card may have been deleted by the creator."}
        </p>
        <Link
          href="/wall"
          className="inline-flex items-center gap-2 rounded-full bg-[#FF5A36] px-5 py-2.5 text-xs font-extrabold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Community Wall</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href={`/u/${card.author.username}`}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-500 hover:text-[#FF5A36] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to @{card.author.username}&apos;s profile</span>
        </Link>

        <button
          type="button"
          onClick={handleCopyPermalink}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span>Link Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Permalink</span>
            </>
          )}
        </button>
      </div>

      <QACard item={card} onOpenStoryModal={(c) => setStoryCard(c)} />

      {/* Direct CTA to Ask this Creator next */}
      <div className="rounded-3xl border border-orange-200 bg-gradient-to-r from-orange-50 via-white to-rose-50 p-5 text-center shadow-sm space-y-3">
        <p className="text-sm font-black text-slate-900">
          Want to ask @{card.author.username} something anonymously?
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setAskOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#FF5A36] px-6 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <MessageCircleQuestion className="h-4 w-4" />
            <span>Ask @{card.author.username} Next</span>
          </button>
          <Link
            href={`/u/${card.author.username}`}
            className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 transition"
          >
            View All Answers
          </Link>
        </div>
      </div>

      <StoryCardModal card={storyCard} onClose={() => setStoryCard(null)} />

      <AskComposerModal
        isOpen={askOpen}
        onClose={() => setAskOpen(false)}
        recipientUsername={card.author.username}
        recipientDisplayName={card.author.display_name}
        recipientAvatar={card.author.avatar_url}
      />
    </div>
  );
}
