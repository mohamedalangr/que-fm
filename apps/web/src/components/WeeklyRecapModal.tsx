"use client";

import React, { useState } from "react";
import { UserPublicProfile } from "@voxa/shared";
import { Download, Flame, Heart, MessageCircle, Users, X } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

interface WeeklyRecapModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserPublicProfile | null;
}

export function WeeklyRecapModal({
  isOpen,
  onClose,
  user,
}: WeeklyRecapModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";
  const [downloading, setDownloading] = useState(false);

  if (!isOpen || !user) return null;

  const accent = user.accent_color || "#FF5A36";

  const handleDownloadRecap = () => {
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
      grad.addColorStop(0, "#0F172A");
      grad.addColorStop(0.55, "#1E293B");
      grad.addColorStop(1, accent);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);

      // Header
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 46px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isAr ? "ملخص QUE.FM" : "QUE.FM RECAP", 540, 240);

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "600 34px sans-serif";
      ctx.fillText(`@${user.username}`, 540, 310);

      // Stats Card
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.roundRect(100, 420, 880, 960, 48);
      ctx.fill();

      const stats = isAr
        ? [
            { label: "إجمالي الإجابات", value: String(user.answered_count || 0) },
            { label: "إجمالي التفاعلات", value: String(user.total_likes_count || 0) },
            { label: "سلسلة النشاط", value: `${user.streak_days || 0} يوم` },
            { label: "المتابعون", value: String(user.followers_count || 0) },
          ]
        : [
            { label: "ANSWERS PUBLISHED", value: String(user.answered_count || 0) },
            { label: "TOTAL REACTIONS", value: String(user.total_likes_count || 0) },
            { label: "ACTIVE STREAK", value: `${user.streak_days || 0} DAYS` },
            { label: "FOLLOWERS", value: String(user.followers_count || 0) },
          ];

      let y = 570;
      stats.forEach((s) => {
        ctx.fillStyle = accent;
        ctx.font = "bold 84px sans-serif";
        ctx.fillText(s.value, 540, y);
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.font = "bold 28px sans-serif";
        ctx.fillText(s.label, 540, y + 52);
        y += 215;
      });

      // Footer
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 36px sans-serif";
      ctx.fillText(
        isAr
          ? `اسألني أي شيء: que.fm/@${user.username}`
          : `Ask me anything: que.fm/@${user.username}`,
        540,
        1680
      );

      const link = document.createElement("a");
      link.download = `quefm-recap-${user.username}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setTimeout(() => setDownloading(false), 600);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="w-full max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl animate-voxa-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            {isAr ? "ملخص حسابك على Que.fm" : "Your Que.fm Recap"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold tracking-wider text-slate-400">
              @{user.username}
            </div>
            <h4 className="text-lg font-bold text-slate-900">{user.display_name}</h4>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-center">
              <MessageCircle
                className="mx-auto mb-1 h-4 w-4"
                style={{ color: accent }}
              />
              <div className="text-xl font-bold text-slate-900">{user.answered_count || 0}</div>
              <div className="text-[11px] text-slate-500">{isAr ? "الإجابات" : "Answers"}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-center">
              <Heart
                className="mx-auto mb-1 h-4 w-4"
                style={{ color: accent }}
              />
              <div className="text-xl font-bold text-slate-900">
                {user.total_likes_count || 0}
              </div>
              <div className="text-[11px] text-slate-500">{isAr ? "التفاعلات" : "Reactions"}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-center">
              <Flame
                className="mx-auto mb-1 h-4 w-4"
                style={{ color: accent }}
              />
              <div className="text-xl font-bold text-slate-900">
                {isAr ? `${user.streak_days || 0} ي` : `${user.streak_days || 0}d`}
              </div>
              <div className="text-[11px] text-slate-500">{isAr ? "السلسلة" : "Streak"}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-center">
              <Users
                className="mx-auto mb-1 h-4 w-4"
                style={{ color: accent }}
              />
              <div className="text-xl font-bold text-slate-900">
                {user.followers_count || 0}
              </div>
              <div className="text-[11px] text-slate-500">{isAr ? "المتابعون" : "Followers"}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadRecap}
            disabled={downloading}
            style={{ backgroundColor: accent }}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-white hover:opacity-95 transition"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloading
                ? isAr
                  ? "جارٍ إنشاء بطاقة القصة..."
                  : "Generating Story Card..."
                : isAr
                ? "تحميل بطاقة القصة"
                : "Download Story Card"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
