"use client";

import React, { useEffect, useState } from "react";
import { UserPublicProfile } from "@voxa/shared";
import { Check, Copy, Download, Link as LinkIcon, Sparkles, X } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

interface StoryLinkStickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserPublicProfile | null;
}

const PRESETS_EN = [
  "Ask me anything anonymously!",
  "Send me a hot take — I'll reply with a 15s voice note",
  "Drop an anonymous confession or question",
];

const PRESETS_AR = [
  "اسألني أي شيء بشكل مجهول!",
  "أرسل لي رأيك الجريء وسأرد عليك برسالة صوتية",
  "اترك لي اعترافاً أو سؤالاً مجهولاً الآن",
];

/**
 * Feature 5: Direct Instagram / TikTok / WhatsApp Story "Link Sticker" Generator.
 * Generates a 1080x1920 vertical Story background template telling followers where to tap,
 * and copies the creator's `que.fm/@username` link to clipboard in 1 tap.
 */
export function StoryLinkStickerModal({
  isOpen,
  onClose,
  user,
}: StoryLinkStickerModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";
  const presets = isAr ? PRESETS_AR : PRESETS_EN;
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [promptHeadline, setPromptHeadline] = useState(presets[0]);

  useEffect(() => {
    setPromptHeadline(isAr ? PRESETS_AR[0] : PRESETS_EN[0]);
  }, [isAr]);

  if (!isOpen || !user) return null;

  const profileUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/@${user.username}`
      : `https://que-fm.vercel.app/@${user.username}`;

  const accent = user.accent_color || "#FF5A36";

  const handleCopyAndDownload = () => {
    setDownloading(true);
    navigator.clipboard.writeText(profileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Personal Creator Accent Gradient Background
      const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
      grad.addColorStop(0, accent);
      grad.addColorStop(0.6, "#1E293B");
      grad.addColorStop(1, "#0F172A");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);

      // White Center Card
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(100, 380, 880, 740, 56);
      ctx.fill();

      // Top Badge
      ctx.fillStyle = accent;
      ctx.font = "bold 34px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`@${user.username} on QUE.FM`, 540, 485);

      // Main Prompt Text
      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 62px sans-serif";
      const lines = wrapText(ctx, promptHeadline, 740);
      let y = 620;
      lines.forEach((line) => {
        ctx.fillText(line, 540, y);
        y += 80;
      });

      // Subtext
      ctx.fillStyle = "#64748B";
      ctx.font = "bold 32px sans-serif";
      ctx.fillText(
        isAr
          ? "مجهول 100% • ردود صوتية ونصية"
          : "100% Anonymous • Voice & Text Replies",
        540,
        990
      );

      // Dashed Link Sticker Target Zone at Bottom
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 6;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.roundRect(220, 1260, 640, 210, 44);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 40px sans-serif";
      ctx.fillText(
        isAr ? "أضف ملصق الرابط هنا" : "PASTE LINK STICKER HERE",
        540,
        1355
      );
      ctx.font = "32px sans-serif";
      ctx.fillText(`que.fm/@${user.username}`, 540, 1415);

      const a = document.createElement("a");
      a.download = `quefm-story-${user.username}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        dir={isAr ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#FF5A36]" />
            <h3 className="text-base font-black text-slate-900">
              {isAr
                ? "عدّة قصص إنستغرام وواتساب"
                : "Instagram & WhatsApp Story Kit"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Headline Chips */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setPromptHeadline(preset)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                promptHeadline === preset
                  ? "border-[#FF5A36] bg-orange-50 text-[#FF5A36]"
                  : "border-slate-200 bg-slate-50 text-slate-600"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Live 9:16 Story Preview */}
        <div className="mx-auto max-w-[270px] rounded-3xl bg-gradient-to-b from-[#FF3B5C] via-[#FF5A36] to-slate-950 p-5 text-center text-white shadow-xl">
          <div className="rounded-2xl bg-white p-4 text-slate-900 shadow-lg mb-5">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#FF5A36] mb-1">
              @{user.username} • QUE.FM
            </div>
            <p className="text-base font-black leading-snug mb-2">
              {promptHeadline}
            </p>
            <span className="text-[10px] font-bold text-slate-400">
              {isAr
                ? "مجهول 100% • بدون حسابات وهمية"
                : "100% Anonymous • Zero Fake Bots"}
            </span>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-white/80 bg-white/15 py-3 px-3 backdrop-blur-xs">
            <div className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-black text-[#FF5A36] shadow">
              <LinkIcon className="h-3.5 w-3.5" />
              <span>QUE.FM/@{user.username.toUpperCase()}</span>
            </div>
            <p className="text-[10px] font-bold text-white/90 mt-1.5">
              {isAr
                ? "ألصق ملصق الرابط هنا في إنستغرام أو واتساب"
                : "Paste your Link Sticker right here on Instagram/WhatsApp"}
            </p>
          </div>
        </div>

        {/* 2-Step Instructions + Action Buttons */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={handleCopyAndDownload}
            disabled={downloading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-xs font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] transition"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloading
                ? isAr
                  ? "جارٍ تجهيز القصة..."
                  : "Preparing Story..."
                : isAr
                ? "1. انسخ الرابط وحمّل قالب القصة (9:16)"
                : "1. Copy My Link & Download Story Template (9:16)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(profileUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                <span>
                  {isAr ? `تم النسخ: ${profileUrl}` : `Copied: ${profileUrl}`}
                </span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? `نسخ الرابط فقط`
                    : `Copy Link Only (${profileUrl})`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}
