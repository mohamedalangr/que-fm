"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QACardItem } from "@voxa/shared";
import { ArrowLeft, EyeOff, Send } from "lucide-react";
import { voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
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
  const [followUpText, setFollowUpText] = useState("");
  const [followUpAnon, setFollowUpAnon] = useState(true);
  const [sendingFollowUp, setSendingFollowUp] = useState(false);
  const [followUpReceipt, setFollowUpReceipt] = useState<string | null>(null);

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
            defaultOpenThread={true}
            onOpenStoryModal={(c) => setStoryItem(c)}
          />

          <form
            dir={lang === "ar" ? "rtl" : "ltr"}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!card || followUpText.trim().length < 2) return;
              setSendingFollowUp(true);
              setFollowUpReceipt(null);
              try {
                const res = await voxaApi.submitQuestion({
                  recipient_username: card.author.username,
                  body: followUpText.trim(),
                  is_anonymous: followUpAnon,
                  question_mode: "friend",
                });
                playVoxaSfx("success");
                setFollowUpReceipt(res.message);
                if (res.vibe_shield_passed) setFollowUpText("");
              } catch (err: unknown) {
                setFollowUpReceipt(
                  err instanceof Error ? err.message : "Could not send question."
                );
              } finally {
                setSendingFollowUp(false);
              }
            }}
            className="sticky bottom-16 sm:bottom-4 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-3.5 space-y-2.5 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                {lang === "ar"
                  ? `اسأل @${card.author.username} سؤالاً`
                  : `Ask @${card.author.username} a question`}
              </div>
              <Link
                href={`/@${card.author.username}`}
                className="text-[11px] font-bold text-[#FF5A36] hover:underline"
              >
                {lang === "ar" ? "عرض الملف الشخصي" : "View Profile"}
              </Link>
            </div>

            <textarea
              rows={2}
              maxLength={300}
              value={followUpText}
              onChange={(e) => setFollowUpText(e.target.value)}
              placeholder={
                lang === "ar"
                  ? `اكتب سؤالك لـ @${card.author.username}...`
                  : `Write a question for @${card.author.username}...`
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setFollowUpAnon((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                  followUpAnon
                    ? "border-slate-200 bg-slate-100 text-slate-700"
                    : "border-[#FF5A36]/30 bg-orange-50 text-[#FF5A36]"
                }`}
              >
                <EyeOff className="h-3 w-3" />
                <span>
                  {followUpAnon
                    ? lang === "ar"
                      ? "مجهول"
                      : "Anonymous"
                    : lang === "ar"
                    ? "باسمك"
                    : "Signed-in"}
                </span>
              </button>

              <button
                type="submit"
                disabled={sendingFollowUp || followUpText.trim().length < 2}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#e94d2b] disabled:opacity-45 transition"
              >
                <Send className="h-3 w-3" />
                <span>
                  {sendingFollowUp
                    ? lang === "ar"
                      ? "جارٍ الإرسال..."
                      : "Sending..."
                    : lang === "ar"
                    ? "إرسال"
                    : "Send"}
                </span>
              </button>
            </div>

            {followUpReceipt && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                {followUpReceipt}
              </div>
            )}
          </form>
        </>
      )}

      {storyItem && (
        <StoryCardModal card={storyItem} onClose={() => setStoryItem(null)} />
      )}
    </div>
  );
}
