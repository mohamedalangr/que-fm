"use client";

import React from "react";
import { Download, ShieldCheck, Smartphone } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

const LATEST_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL ||
  "https://github.com/mohamedalangr/voxa-platform/releases/latest/download/voxa-android.apk";

export function MobileAppDownloadCard() {
  const { lang } = useVoxaLang();
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(
    LATEST_APK_URL
  )}`;

  return (
    <section className="mx-auto mt-8 sm:mt-10 w-full max-w-5xl px-0 sm:px-2">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-5 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3 text-center md:text-start max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-extrabold text-[#FF5A36]">
              <Smartphone className="h-3.5 w-3.5" />
              <span>
                {lang === "ar"
                  ? "تطبيق أندرويد الرسمي • أحدث إصدار تلقائياً"
                  : "Official Android App • Always Latest Version"}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              {lang === "ar"
                ? "حمّل تطبيق Que.fm على هاتفك الآن"
                : "Get the Que.fm Android App"}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {lang === "ar"
                ? "امسح رمز QR بكاميرا هاتفك أو اضغط زر التحميل المباشر لتثبيت أحدث إصدار من تطبيق Que.fm مع تسجيل دخول جوجل، الإشعارات، والردود الصوتية."
                : "Scan the QR code with your phone camera or tap Download to install the latest signed Que.fm Android app with Google login, notifications, and 60fps animations."}
            </p>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1">
              <a
                href={LATEST_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#FF5A36] px-6 py-3 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-[#FF5A36]/30 hover:bg-[#e94d2b] transition"
              >
                <Download className="h-4 w-4" />
                <span>
                  {lang === "ar"
                    ? "تحميل تطبيق أندرويد (.apk)"
                    : "Download Android App (.apk)"}
                </span>
              </a>

              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {lang === "ar"
                    ? "نسخة موقّعة وآمنة • تحديث تلقائي للرابط"
                    : "Signed APK • Auto-Updated Latest Release"}
                </span>
              </div>
            </div>

            <div className="pt-2 text-[11px] text-slate-400">
              {lang === "ar"
                ? "التثبيت السريع: 1) حمّل الملف  ←  2) اسمح بالتثبيت من هذا المصدر  ←  3) افتح Que.fm"
                : "Quick install: 1) Download APK → 2) Allow 'Install from this source' → 3) Open Que.fm"}
            </div>
          </div>

          {/* Auto-Updating Latest Version QR Code */}
          <div className="shrink-0 flex flex-col items-center rounded-2xl bg-white p-4 text-slate-900 shadow-lg">
            <img
              src={qrImageUrl}
              alt="Scan to download latest Que.fm Android App"
              className="h-40 w-40 rounded-xl"
            />
            <span className="mt-2 text-[11px] font-black text-slate-800">
              {lang === "ar" ? "امسح لتحميل أحدث نسخة" : "Scan for Latest APK"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
