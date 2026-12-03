"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="mx-auto flex min-h-[68vh] max-w-md flex-col items-center justify-center text-center"
    >
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 shadow-sm space-y-4 animate-voxa-pop">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-black text-slate-900">
          {isAr ? "حدث خطأ غير متوقع" : "Something went wrong"}
        </h1>
        <p className="text-xs text-slate-500">
          {isAr
            ? "واجهنا مشكلة بسيطة أثناء تحميل الصفحة. جرّب إعادة المحاولة أو العودة إلى الحائط."
            : "We hit an unexpected bump loading this view. Try refreshing or jump back to the Wall."}
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isAr ? "إعادة المحاولة" : "Try Again"}</span>
          </button>
          <Link
            href="/wall"
            className="rounded-full border border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 transition"
          >
            {isAr ? "العودة للحائط" : "Back to Wall"}
          </Link>
        </div>
      </div>
    </div>
  );
}
