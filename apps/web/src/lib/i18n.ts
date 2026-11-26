"use client";

import { useEffect, useState } from "react";

export type VoxaLang = "en" | "ar";

export const LANG_STORAGE_KEY = "voxa_lang";

export const TRANSLATIONS = {
  en: {
    wall: "Wall",
    inbox: "Inbox",
    profile: "Profile",
    settings: "Settings",
    topQuestions: "Top questions",
    browseAll: "Browse all",
    answerBtn: "Answer",
    topCreators: "Top Creators This Week • Streak Leaderboard",
    tapToAsk: "Tap to Ask",
    latestAnswers: "Latest Answers",
    all: "All",
    voice: "Voice",
    following: "Following",
    askPlaceholder: "What, when, why... ask",
    askingAnonymously: "Asking Anonymously",
    randomIdea: "Random idea",
    pinnedAnswer: "📌 Pinned Answer",
    pinToProfile: "Pin",
    unpin: "Unpin",
    qrCode: "QR Code",
    share: "Share",
    chatAnonymously: "Chat Anonymously",
  },
  ar: {
    wall: "الحائط",
    inbox: "الوارد",
    profile: "حسابي",
    settings: "الإعدادات",
    topQuestions: "أشهر الأسئلة",
    browseAll: "عرض الكل",
    answerBtn: "أجب الآن",
    topCreators: "أبرز صناع المحتوى هذا الأسبوع • سلسلة التفاعل",
    tapToAsk: "اضغط للسؤال",
    latestAnswers: "أحدث الإجابات",
    all: "الكل",
    voice: "صوتيات 15ث",
    following: "أتابعهم",
    askPlaceholder: "اسألني أي سؤال مجهول أو صريح...",
    askingAnonymously: "سؤال مجهول الهوية 🕵️",
    randomIdea: "سؤال عشوائي",
    pinnedAnswer: "📌 إجابة مثبتة",
    pinToProfile: "تثبيت",
    unpin: "إلغاء التثبيت",
    qrCode: "رمز QR",
    share: "مشاركة",
    chatAnonymously: "دردشة مجهولة",
  },
} as const;

export function getStoredLang(): VoxaLang {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
  return saved === "ar" ? "ar" : "en";
}

export function setStoredLang(lang: VoxaLang): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = lang;
  window.dispatchEvent(new Event("voxa-lang-change"));
}

export function useVoxaLang() {
  const [lang, setLang] = useState<VoxaLang>("en");

  useEffect(() => {
    const sync = () => {
      const current = getStoredLang();
      setLang(current);
      document.documentElement.dir = current === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = current;
    };
    sync();
    window.addEventListener("voxa-lang-change", sync);
    return () => window.removeEventListener("voxa-lang-change", sync);
  }, []);

  const toggleLang = () => {
    const next: VoxaLang = lang === "en" ? "ar" : "en";
    setStoredLang(next);
  };

  return {
    lang,
    isRtl: lang === "ar",
    t: TRANSLATIONS[lang],
    toggleLang,
  };
}
