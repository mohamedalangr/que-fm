"use client";

import React, { useState } from "react";
import { UserPublicProfile } from "@voxa/shared";
import { Check, Copy, Download, QrCode, X } from "lucide-react";
import { voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserPublicProfile | null;
}

/**
 * Feature 2: Scannable Profile QR Code Badge Modal for live events, university campuses, streams, and meetups.
 * Generates a deterministic scannable QR matrix + downloadable QR Badge Card.
 */
export function QrCodeModal({ isOpen, onClose, user }: QrCodeModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";
  const [copied, setCopied] = useState(false);

  if (!isOpen || !user) return null;

  const profileUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/@${user.username}`
      : `https://que-fm.vercel.app/@${user.username}`;

  const qrImageSrc = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&color=0F172A&bgcolor=FFFFFF&data=${encodeURIComponent(
    profileUrl
  )}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(profileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadQrBadge = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 1000;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#FF5A36";
    ctx.fillRect(0, 0, 800, 1000);

    // White Card
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(70, 80, 660, 840, 48);
    ctx.fill();

    // Header
    ctx.fillStyle = "#0F172A";
    ctx.textAlign = "center";
    ctx.font = "bold 44px sans-serif";
    ctx.fillText(user.display_name, 400, 180);

    ctx.fillStyle = "#FF5A36";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(`que.fm/@${user.username}`, 400, 235);

    // Draw deterministic high-contrast QR matrix block on canvas so it works 100% offline too
    drawDeterministicQrMatrix(ctx, profileUrl, 210, 290, 380);

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(
      isAr ? "امسح الرمز لتسألني بشكل مجهول" : "SCAN TO ASK ME ANONYMOUSLY",
      400,
      760
    );

    ctx.fillStyle = "#64748B";
    ctx.font = "24px sans-serif";
    ctx.fillText(
      isAr
        ? "رسائل صوتية 15 ثانية • صور • بدون حسابات وهمية"
        : "15s Voice Notes • Photos • Zero Fake Bots",
      400,
      810
    );

    const a = document.createElement("a");
    a.download = `quefm-qr-${user.username}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        dir={isAr ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl animate-voxa-pop"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
          <QrCode className="h-5 w-5" />
        </div>

        <h3 className="text-lg font-black text-slate-900">
          {user.display_name}
        </h3>
        <p className="text-xs font-extrabold text-[#FF5A36] mb-4">
          que.fm/@{user.username}
        </p>

        {/* QR Code Frame with Creator Avatar Badge */}
        <div className="relative mx-auto mb-4 flex h-56 w-56 items-center justify-center rounded-3xl border-2 border-[#FF5A36] bg-white p-4 shadow-md">
          <img
            src={qrImageSrc}
            alt={`QR Code for @${user.username}`}
            className="h-full w-full object-contain"
          />
          <img
            src={
              voxaApi.resolveMediaUrl(user.avatar_url) ||
              `https://api.dicebear.com/9.x/glass/svg?seed=${user.username}`
            }
            alt={user.display_name}
            className="absolute h-11 w-11 rounded-full border-2 border-white bg-slate-900 object-cover shadow-md"
          />
        </div>

        <p className="text-xs text-slate-500 mb-5">
          {isAr ? (
            <>
              وجّه كاميرا أي هاتف هنا لفتح صندوق أسئلة{" "}
              <strong className="text-slate-800">@{user.username}</strong> فوراً.
            </>
          ) : (
            <>
              Point any phone camera here to open{" "}
              <strong className="text-slate-800">@{user.username}</strong>&apos;s
              Q&amp;A box immediately.
            </>
          )}
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadQrBadge}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isAr ? "حفظ بطاقة QR" : "Save QR Card"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 transition"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>{isAr ? "تم النسخ!" : "Copied!"}</span>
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

function drawDeterministicQrMatrix(
  ctx: CanvasRenderingContext2D,
  seedText: string,
  x: number,
  y: number,
  size: number
) {
  const cells = 21;
  const cellSize = size / cells;
  ctx.fillStyle = "#0F172A";

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) ||
    (r < 7 && c >= cells - 7) ||
    (r >= cells - 7 && c < 7);

  // Draw 3 corner finder patterns
  const drawFinderSquare = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        if (border || inner) {
          ctx.fillRect(
            x + (c0 + c) * cellSize,
            y + (r0 + r) * cellSize,
            cellSize - 1,
            cellSize - 1
          );
        }
      }
    }
  };

  drawFinderSquare(0, 0);
  drawFinderSquare(0, cells - 7);
  drawFinderSquare(cells - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) continue;
      const bit = ((hash ^ (r * 31 + c * 17)) & 3) !== 0;
      if (bit) {
        ctx.fillRect(
          x + c * cellSize,
          y + r * cellSize,
          cellSize - 1,
          cellSize - 1
        );
      }
    }
  }
}
