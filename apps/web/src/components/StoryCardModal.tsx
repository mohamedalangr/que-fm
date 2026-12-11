"use client";

import React, { useState } from "react";
import { CARD_THEMES, CardTheme, QACardItem } from "@voxa/shared";
import {
  Check,
  Copy,
  Crown,
  Download,
  Palette,
  Share2,
  Volume2,
  X,
} from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";

interface StoryCardModalProps {
  card: QACardItem | null;
  onClose: () => void;
}

const STORY_PALETTES: Record<
  CardTheme,
  {
    bgStart: string;
    bgEnd: string;
    cardBg: string;
    borderHex: string;
    titleHex: string;
    bodyHex: string;
    accentHex: string;
  }
> = {
  "sunset-glow": {
    bgStart: "#FFF7F5",
    bgEnd: "#FFE4DC",
    cardBg: "#FFFFFF",
    borderHex: "#FF5A36",
    titleHex: "#0F172A",
    bodyHex: "#334155",
    accentHex: "#FF5A36",
  },
  midnight: {
    bgStart: "#090D16",
    bgEnd: "#1E1B4B",
    cardBg: "#0F172A",
    borderHex: "#818CF8",
    titleHex: "#FFFFFF",
    bodyHex: "#CBD5E1",
    accentHex: "#818CF8",
  },
  "neon-pulse": {
    bgStart: "#2E1065",
    bgEnd: "#4C0519",
    cardBg: "#1E1B4B",
    borderHex: "#F43F5E",
    titleHex: "#FFFFFF",
    bodyHex: "#E2E8F0",
    accentHex: "#FB7185",
  },
  "cyber-mint": {
    bgStart: "#022C22",
    bgEnd: "#0F172A",
    cardBg: "#064E3B",
    borderHex: "#34D399",
    titleHex: "#FFFFFF",
    bodyHex: "#D1FAE5",
    accentHex: "#34D399",
  },
  "minimal-mono": {
    bgStart: "#F8FAFC",
    bgEnd: "#E2E8F0",
    cardBg: "#FFFFFF",
    borderHex: "#0F172A",
    titleHex: "#0F172A",
    bodyHex: "#334155",
    accentHex: "#0F172A",
  },
};

const hasArabicText = (text: string): boolean => /[\u0600-\u06FF]/.test(text);

export function StoryCardModal({ card, onClose }: StoryCardModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState<CardTheme>(
    card?.card_theme || "sunset-glow"
  );
  const [aspectRatio, setAspectRatio] = useState<"9:16" | "1:1">("9:16");

  if (!card) return null;

  const palette =
    STORY_PALETTES[selectedTheme] || STORY_PALETTES["sunset-glow"];

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/q/${card.answer_id}`;
    navigator.clipboard.writeText(url).catch(() => {});
    playVoxaSfx("pop");
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const renderStoryCanvas = (): HTMLCanvasElement | null => {
    const isStory = aspectRatio === "9:16";
    const width = 1080;
    const height = isStory ? 1920 : 1080;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, palette.bgStart);
    grad.addColorStop(1, palette.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Card container frame
    const cardTop = isStory ? 280 : 100;
    const cardHeight = isStory ? 1360 : 880;
    ctx.fillStyle = palette.cardBg;
    ctx.strokeStyle = palette.borderHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(90, cardTop, 900, cardHeight, 44);
    ctx.fill();
    ctx.stroke();

    // Top badge
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = palette.accentHex;
    ctx.font = "bold 28px sans-serif";

    let topBadgeText = "";
    if (card.is_super_ask) {
      topBadgeText = "VIP SUPER ASK · QUE.FM";
    } else if (card.question_mode === "versus" && card.poll_option_a && card.poll_option_b) {
      topBadgeText = "VERSUS POLL · QUE.FM";
    } else if (card.question_mode === "shoutout") {
      topBadgeText = "COMMUNITY SHOUTOUT · QUE.FM";
    } else {
      topBadgeText = card.question_is_anonymous
        ? "ASKED ANONYMOUSLY · QUE.FM"
        : `ASKED BY @${card.question_sender?.username || "USER"} · QUE.FM`;
    }

    ctx.fillText(topBadgeText, 150, cardTop + 85);

    // Question text (auto RTL if Arabic)
    const qRtl = hasArabicText(card.question_body);
    ctx.direction = qRtl ? "rtl" : "ltr";
    ctx.textAlign = qRtl ? "right" : "left";
    ctx.fillStyle = palette.titleHex;
    ctx.font = "bold 44px sans-serif";
    const qLines = wrapCanvasText(ctx, card.question_body, 780);
    let y = cardTop + 160;
    const qX = qRtl ? 930 : 150;
    qLines.slice(0, isStory ? 5 : 3).forEach((line) => {
      ctx.fillText(line, qX, y);
      y += 58;
    });

    // If Versus Poll, render visual poll bars
    if (card.question_mode === "versus" && card.poll_option_a && card.poll_option_b) {
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      y += 20;

      const totalVotes = (card.poll_votes_a || 1) + (card.poll_votes_b || 1);
      const pctA = Math.round(((card.poll_votes_a || 1) / totalVotes) * 100);
      const pctB = 100 - pctA;

      // Option A bar
      ctx.fillStyle = palette.accentHex;
      ctx.font = "bold 28px sans-serif";
      ctx.fillText(card.poll_option_a, 150, y);
      y += 40;

      const barWidth = 600;
      const barHeight = 40;
      // Background bar
      ctx.fillStyle = palette.borderHex + "40";
      ctx.roundRect(150, y, barWidth, barHeight, 20);
      ctx.fill();
      // Filled bar A
      ctx.fillStyle = palette.accentHex;
      ctx.roundRect(150, y, (barWidth * pctA) / 100, barHeight, 20);
      ctx.fill();
      // Percentage text
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(`${pctA}%`, 160, y + 28);

      y += 60;

      // Option B bar
      ctx.fillStyle = palette.secondaryHex || "#0ea5e9";
      ctx.font = "bold 28px sans-serif";
      ctx.fillText(card.poll_option_b, 150, y);
      y += 40;

      // Background bar
      ctx.fillStyle = (palette.secondaryHex || "#0ea5e9") + "40";
      ctx.roundRect(150, y, barWidth, barHeight, 20);
      ctx.fill();
      // Filled bar B
      ctx.fillStyle = palette.secondaryHex || "#0ea5e9";
      ctx.roundRect(150, y, (barWidth * pctB) / 100, barHeight, 20);
      ctx.fill();
      // Percentage text
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(`${pctB}%`, 160, y + 28);

      y += 80;
      ctx.strokeStyle = palette.borderHex;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(150, y);
      ctx.lineTo(930, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      y += 64;
    } else {
      // Regular separator for non-poll questions
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      y += 20;
      ctx.strokeStyle = palette.borderHex;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(150, y);
      ctx.lineTo(930, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      y += 64;
    }

    // Animated Waveform Bars if Voice Answer exists
    if (card.audio_url) {
      ctx.fillStyle = palette.accentHex;
      ctx.font = "bold 30px sans-serif";
      ctx.fillText(
        `15S VOICE REPLY (${card.audio_duration_sec || 7}S)`,
        150,
        y
      );
      y += 35;

      const peaks =
        card.waveform_peaks && card.waveform_peaks.length > 0
          ? card.waveform_peaks
          : [0.35, 0.7, 0.55, 0.9, 0.6, 0.8, 0.45, 0.95, 0.75, 0.5, 0.85, 0.6];
      const barW = 14;
      const barGap = 10;
      peaks.slice(0, 28).forEach((p, idx) => {
        const bh = Math.max(14, Math.round(p * 64));
        const bx = 150 + idx * (barW + barGap);
        const by = y + (68 - bh) / 2;
        ctx.fillStyle = palette.accentHex;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, bh, 7);
        ctx.fill();
      });
      y += 105;
    }

    if (card.text_body) {
      const aRtl = hasArabicText(card.text_body);
      ctx.direction = aRtl ? "rtl" : "ltr";
      ctx.textAlign = aRtl ? "right" : "left";
      ctx.fillStyle = palette.bodyHex;
      ctx.font = "36px sans-serif";
      const aLines = wrapCanvasText(ctx, card.text_body, 780);
      const aX = aRtl ? 930 : 150;
      aLines.slice(0, isStory ? 8 : 4).forEach((line) => {
        ctx.fillText(line, aX, y);
        y += 50;
      });
      ctx.direction = "ltr";
      ctx.textAlign = "left";
    }

    // Footer Watermark
    const footerY = cardTop + cardHeight - 95;
    ctx.fillStyle = palette.titleHex;
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(
      `${card.author.display_name} (@${card.author.username})`,
      150,
      footerY
    );
    ctx.fillStyle = palette.accentHex;
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(
      `Ask me anything → quefm.space/@${card.author.username}`,
      150,
      footerY + 46
    );

    return canvas;
  };

  const handleDownloadStoryPng = () => {
    setDownloading(true);
    playVoxaSfx("success");
    try {
      const canvas = renderStoryCanvas();
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = `quefm-${aspectRatio.replace(":", "x")}-${
        card.author.username
      }.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeShareStory = async () => {
    setSharing(true);
    try {
      const canvas = renderStoryCanvas();
      if (!canvas) return;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (blob && typeof navigator !== "undefined") {
        const file = new File(
          [blob],
          `quefm-${card.author.username}.png`,
          { type: "image/png" }
        );
        if (
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: `Que.fm — @${card.author.username}`,
            url: `${window.location.origin}/q/${card.answer_id}`,
          });
          playVoxaSfx("success");
          return;
        }
      }
      handleDownloadStoryPng();
    } catch {
      // user cancelled or native share unsupported
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? "rtl" : "ltr"}
        className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-extrabold text-slate-900">
            {isAr ? "مشاركة بطاقة القصة" : "Share Q&A Story Card"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Theme & Aspect Ratio Selector Row */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Palette className="h-3.5 w-3.5 text-slate-400" />
            {(Object.keys(CARD_THEMES) as CardTheme[]).map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => setSelectedTheme(th)}
                title={CARD_THEMES[th].name}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold transition ${
                  selectedTheme === th
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {CARD_THEMES[th].name.split(" ")[0]}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-extrabold">
            <button
              type="button"
              onClick={() => setAspectRatio("9:16")}
              className={`rounded-full px-2 py-0.5 ${
                aspectRatio === "9:16"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600"
              }`}
            >
              {isAr ? "9:16 قصة" : "9:16 Story"}
            </button>
            <button
              type="button"
              onClick={() => setAspectRatio("1:1")}
              className={`rounded-full px-2 py-0.5 ${
                aspectRatio === "1:1"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600"
              }`}
            >
              {isAr ? "1:1 مربع" : "1:1 Square"}
            </button>
          </div>
        </div>

        {/* Dynamic Live Preview Card */}
        <div
          className="rounded-2xl border-2 p-5 transition-colors"
          style={{
            backgroundColor: palette.cardBg,
            borderColor: palette.borderHex,
          }}
        >
          <div
            className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider mb-2"
            style={{ color: palette.accentHex }}
          >
            {card.is_super_ask ? (
              <>
                <Crown className="h-3.5 w-3.5" />
                <span>{isAr ? "سؤال VIP مميز" : "VIP Super Ask"}</span>
              </>
            ) : (
              <span>{isAr ? "سؤال مجهول" : "Asked anonymously"}</span>
            )}
          </div>

          <p
            dir="auto"
            className="text-base font-extrabold leading-snug mb-3"
            style={{ color: palette.titleHex }}
          >
            {card.question_body}
          </p>

          <div
            className="h-px w-full my-3 opacity-25"
            style={{ backgroundColor: palette.borderHex }}
          />

          {card.text_body && (
            <p
              dir="auto"
              className="text-sm leading-relaxed mb-3"
              style={{ color: palette.bodyHex }}
            >
              {card.text_body}
            </p>
          )}

          {card.audio_url && (
            <div
              className="mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
              style={{
                backgroundColor: `${palette.accentHex}22`,
                color: palette.accentHex,
              }}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? `رد صوتي (${card.audio_duration_sec || 7}ث)`
                  : `15s Voice Note (${card.audio_duration_sec || 7}s)`}
              </span>
            </div>
          )}

          <div
            className="flex items-center justify-between pt-2 border-t text-xs"
            style={{ borderColor: `${palette.borderHex}33` }}
          >
            <span className="font-bold" style={{ color: palette.titleHex }}>
              @{card.author.username}
            </span>
            <span className="font-semibold" style={{ color: palette.accentHex }}>
              quefm.space/@{card.author.username}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleNativeShareStory}
            disabled={sharing}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF5A36] px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>
              {sharing ? "..." : isAr ? "مشاركة" : "Share"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadStoryPng}
            disabled={downloading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {downloading ? "..." : isAr ? "حفظ" : "Save PNG"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>{isAr ? "تم النسخ" : "Copied"}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{isAr ? "نسخ الرابط" : "Copy Link"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines;
}
