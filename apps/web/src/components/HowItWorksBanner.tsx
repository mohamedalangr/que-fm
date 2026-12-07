"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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
    <div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#1E1B4B] to-[#0F172A] p-5 sm:p-6 text-white shadow-md">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-slate-300 hover:bg-white/20 hover:text-white transition"
      >
        ✕
      </button>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF5A36] text-lg shadow-sm">
            ✨
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-orange-300">
              {lang === "ar" ? "مرحباً بك في QUE.FM" : "WELCOME TO QUE.FM"}
            </p>
            <h2 className="text-base sm:text-lg font-black leading-snug">
              {lang === "ar"
                ? "الأسئلة تصنع محادثات أفضل."
                : "Questions make better conversations."}
            </h2>
            <p className="text-xs text-slate-300">
              {lang === "ar"
                ? "اسأل بحرية، أجب بصدق، وتواصل مع مجتمعك."
                : "Ask freely, answer honestly, and find your people."}
            </p>
          </div>
        </div>
        <Link
          href="/following"
          className="shrink-0 self-start sm:self-center rounded-full bg-white px-4 py-2 text-xs font-extrabold text-slate-900 shadow-xs hover:bg-orange-50 transition"
        >
          {lang === "ar" ? "اسأل أول سؤال" : "Ask your first question"}
        </Link>
      </div>
    </div>
  );
}
