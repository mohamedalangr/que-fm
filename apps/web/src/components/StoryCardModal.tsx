"use client";

import React, { useState } from "react";
import { QACardItem } from "@voxa/shared";
import { Check, Copy, Download, Volume2, X } from "lucide-react";

interface StoryCardModalProps {
  card: QACardItem | null;
  onClose: () => void;
}

export function StoryCardModal({ card, onClose }: StoryCardModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!card) return null;

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/@${card.author.username}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleDownloadStoryPng = () => {
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Clean Warm Coral-Orange & Daylight White Story Card
      const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
      grad.addColorStop(0, "#FFF7F5");
      grad.addColorStop(1, "#FFE8E2");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);

      // White card frame
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#FF5A36";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(90, 320, 900, 1280, 44);
      ctx.fill();
      ctx.stroke();

      // Top coral pill
      ctx.fillStyle = "#FF5A36";
      ctx.font = "bold 30px sans-serif";
      ctx.fillText("ASKED ON VOXA.FM", 150, 415);

      // Question
      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 46px sans-serif";
      const qLines = wrapCanvasText(ctx, card.question_body, 780);
      let y = 500;
      qLines.slice(0, 5).forEach((line) => {
        ctx.fillText(line, 150, y);
        y += 62;
      });

      y += 25;
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(150, y);
      ctx.lineTo(930, y);
      ctx.stroke();
      y += 70;

      if (card.audio_url) {
        ctx.fillStyle = "#FF5A36";
        ctx.font = "bold 30px sans-serif";
        ctx.fillText(
          `🎙️ Voice Note (${card.audio_duration_sec || 7}s)`,
          150,
          y
        );
        y += 65;
      }

      if (card.text_body) {
        ctx.fillStyle = "#334155";
        ctx.font = "38px sans-serif";
        const aLines = wrapCanvasText(ctx, card.text_body, 780);
        aLines.slice(0, 8).forEach((line) => {
          ctx.fillText(line, 150, y);
          y += 54;
        });
      }

      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 36px sans-serif";
      ctx.fillText(`@${card.author.username}`, 150, 1480);
      ctx.fillStyle = "#FF5A36";
      ctx.font = "30px sans-serif";
      ctx.fillText(
        `Ask me anything → voxa.fm/@${card.author.username}`,
        150,
        1530
      );

      const link = document.createElement("a");
      link.download = `voxa-card-${card.author.username}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold text-slate-900">
            Share Q&A Story Card
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean White Preview Card */}
        <div className="rounded-2xl border-2 border-[#FF5A36] bg-orange-50/40 p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF5A36] mb-2">
            Asked anonymously
          </div>

          <p className="text-base font-extrabold text-slate-900 leading-snug mb-3">
            {card.question_body}
          </p>

          <div className="h-px w-full bg-slate-200 my-3" />

          {card.text_body && (
            <p className="text-sm text-slate-700 leading-relaxed mb-3">
              {card.text_body}
            </p>
          )}

          {card.audio_url && (
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36]/10 px-3 py-1 text-xs font-bold text-[#FF5A36]">
              <Volume2 className="h-3.5 w-3.5" />
              <span>15s Voice Note ({card.audio_duration_sec || 7}s)</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 text-xs">
            <span className="font-bold text-slate-900">
              @{card.author.username}
            </span>
            <span className="font-semibold text-[#FF5A36]">
              voxa.fm/@{card.author.username}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadStoryPng}
            disabled={downloading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF5A36] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? "Saving..." : "Download Image"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Link Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy Profile Link</span>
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
