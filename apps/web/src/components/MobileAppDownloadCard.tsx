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
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3 text-center md:text-start max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-slate-200">
              <Smartphone className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>
                {lang === "ar"
                  ? "تطبيق أندرويد"
                  : "Android App"}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {lang === "ar"
                ? "حمّل تطبيق Que.fm على هاتفك"
                : "Download Que.fm for Android"}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {lang === "ar"
                ? "امسح رمز QR بكاميرا هاتفك أو اضغط للتحميل المباشر لتثبيت أحدث نسخة من تطبيق Que.fm."
                : "Scan the QR code with your phone camera or tap below to install the latest Android release."}
            </p>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1">
              <a
                href={LATEST_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF5A36] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#e94d2b] transition"
              >
                <Download className="h-4 w-4" />
                <span>
                  {lang === "ar"
                    ? "تحميل تطبيق أندرويد (.apk)"
                    : "Download Android (.apk)"}
                </span>
              </a>

              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>
                  {lang === "ar"
                    ? "نسخة رسمية • رابط محدّث دائماً"
                    : "Direct APK • Always up to date"}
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
