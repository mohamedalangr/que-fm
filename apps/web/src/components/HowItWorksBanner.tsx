"use client";

import React, { useEffect, useState } from "react";
import { useVoxaLang } from "@/lib/i18n";

const DISMISS_KEY = "quefm_how_it_works_dismissed";

export function HowItWorksBanner() {
  const { lang } = useVoxaLang();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.localStorage.getItem(DISMISS_KEY)) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DISMISS_KEY, "1");
    }
    setVisible(false);
  };

  return (
    <div className="mb-4 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50/90 to-amber-50/70 p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">
            {lang === "ar" ? "كيف يعمل Que.fm؟" : "How Que.fm Works"}
          </h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] sm:text-xs font-semibold text-slate-700">
            <span>
              1.{" "}
              {lang === "ar"
                ? "اسأل أي شخص بشكل مجهول أو باسمك"
                : "Ask anyone anonymously or with your @username"}
            </span>
            <span>
              2.{" "}
              {lang === "ar"
                ? "أجب بالنص أو الصوت (15 ثانية)"
                : "Answer with text or 15s voice notes"}
            </span>
            <span>
              3.{" "}
              {lang === "ar"
                ? "شارك رابطك quefm.space/@username"
                : "Share your quefm.space/@username link"}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
        >
          {lang === "ar" ? "فهمت" : "Got it"}
        </button>
      </div>
    </div>
  );
}
