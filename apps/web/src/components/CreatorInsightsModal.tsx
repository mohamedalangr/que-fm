"use client";

import React, { useEffect, useState } from "react";
import { CreatorAnalyticsResponse } from "@voxa/shared";
import { BarChart3, Crown, Eye, Flame, Heart, Mic, ShieldCheck, X } from "lucide-react";
import { voxaApi } from "@/lib/api";

interface CreatorInsightsModalProps {
  isOpen: boolean;
  onClose: () => void;
  username?: string;
}

export function CreatorInsightsModal({
  isOpen,
  onClose,
  username = "layla",
}: CreatorInsightsModalProps) {
  const [data, setData] = useState<CreatorAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    voxaApi
      .getCreatorAnalytics()
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                Creator Insights & Performance
              </h3>
              <p className="text-[11px] font-semibold text-slate-400">
                voxa.fm/@{username} • Live Wall Analytics
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading || !data ? (
          <div className="py-10 text-center text-xs font-bold text-slate-400">
            Loading your creator insights...
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Primary 4 KPI Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                  <Eye className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>Profile Views</span>
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900">
                  {data.profile_views}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Response Rate</span>
                </div>
                <div className="mt-1 text-2xl font-black text-emerald-600">
                  {data.response_rate_percent}%
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                  <Heart className="h-3.5 w-3.5 text-[#FF3B5C]" />
                  <span>Total Likes & Reacts</span>
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900">
                  {data.total_likes_count}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                  <span>VIP Super Asks</span>
                </div>
                <div className="mt-1 text-2xl font-black text-amber-600">
                  {data.super_asks_received}
                </div>
              </div>
            </div>

            {/* Reactions Breakdown Strip */}
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                Audience Reactions Breakdown
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl bg-rose-50/70 py-2">
                  <div className="text-base">❤️</div>
                  <div className="text-xs font-black text-slate-900">
                    {data.reactions_breakdown?.heart || 0}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50/70 py-2">
                  <div className="text-base">😂</div>
                  <div className="text-xs font-black text-slate-900">
                    {data.reactions_breakdown?.laugh || 0}
                  </div>
                </div>
                <div className="rounded-xl bg-orange-50/70 py-2">
                  <div className="text-base">🔥</div>
                  <div className="text-xs font-black text-slate-900">
                    {data.reactions_breakdown?.fire || 0}
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50/70 py-2">
                  <div className="text-base">😮</div>
                  <div className="text-xs font-black text-slate-900">
                    {data.reactions_breakdown?.wow || 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Voice & Vibe Shield Summary */}
            <div className="flex items-center justify-between rounded-2xl border border-orange-200/80 bg-orange-50/50 px-4 py-3 text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>{data.voice_answers_count} Voice Replies</span>
              </span>
              <span>•</span>
              <span>🙈 {data.secret_answers_count} Secret Cards</span>
              <span>•</span>
              <span>🛡️ {data.blocked_spam_count} Bots Blocked</span>
            </div>

            {/* Top Performing Answer */}
            {data.top_answer_question && (
              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-orange-300 mb-1">
                  <span>🏆 Top Performing Q&A Card</span>
                  <span>{data.top_answer_likes} ❤️</span>
                </div>
                <p className="text-xs font-bold text-white line-clamp-2">
                  &ldquo;{data.top_answer_question}&rdquo;
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#FF5A36]">
                <Flame className="h-4 w-4 fill-[#FF5A36]" />
                <span>
                  {data.streak_days}d Streak • {data.coins_balance} 🔥 Coins
                </span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-slate-900 px-5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
