"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AUTH_USER_KEY, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";

const TOP_PROMPTS = [
  {
    id: "tq-1",
    en: "What's a small decision that completely changed your life?",
    ar: "ما هو القرار الصغير الذي غيّر حياتك بالكامل؟",
    tag: "🔥 Trending",
    gradient: "from-[#0F172A] via-[#1E1B4B] to-[#FF5A36]/80",
  },
  {
    id: "tq-2",
    en: "What has life taught you so far?",
    ar: "ماذا علمتك الحياة حتى الآن؟",
    tag: "✨ Deep",
    gradient: "from-[#1E1B4B] via-[#312E81] to-[#EC4899]/80",
  },
  {
    id: "tq-3",
    en: "Drop an unpopular opinion you 100% stand by.",
    ar: "شاركنا رأياً غير شائع تؤمن به 100%.",
    tag: "🎙️ Voice",
    gradient: "from-[#0F172A] via-[#064E3B] to-[#10B981]/80",
  },
  {
    id: "tq-4",
    en: "If you could relive one day from this year, which one?",
    ar: "لو استطعت إعادة يوم واحد من هذه السنة، أي يوم تختار؟",
    tag: "🌙 Late Night",
    gradient: "from-[#18181B] via-[#7C2D12] to-[#F59E0B]/80",
  },
  {
    id: "tq-5",
    en: "What is something people misunderstand about you?",
    ar: "ما هو أكثر شيء يفهمه الناس عنك بشكل خاطئ؟",
    tag: "💬 Real Talk",
    gradient: "from-[#0F172A] via-[#1E3A8A] to-[#3B82F6]/80",
  },
];

export function TopQuestionsCarousel() {
  const { lang } = useVoxaLang();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAnswerPrompt = async (promptId: string, text: string) => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (!raw) {
      router.push("/login");
      return;
    }
    try {
      const me = JSON.parse(raw) as { username?: string };
      if (!me.username) {
        router.push("/login");
        return;
      }
      setBusyId(promptId);
      await voxaApi.submitQuestion({
        recipient_username: me.username,
        body: text,
        is_anonymous: false,
      });
      router.push("/inbox");
    } catch {
      router.push("/inbox");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mb-5 space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-sm font-black text-slate-900">
          {lang === "ar" ? "أبرز الأسئلة" : "Top questions"}
        </h2>
        <span className="text-[11px] font-bold text-slate-400">
          {lang === "ar" ? "اختر وأجب فوراً" : "Tap to answer"}
        </span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
        {TOP_PROMPTS.map((item) => {
          const questionText = lang === "ar" ? item.ar : item.en;
          return (
            <div
              key={item.id}
              className={`relative flex h-44 w-full sm:w-72 md:w-80 shrink-0 flex-col justify-between rounded-2xl bg-gradient-to-b ${item.gradient} p-4 text-white shadow-sm`}
            >
              <span className="self-start rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs">
                {item.tag}
              </span>
              <p className="text-sm font-extrabold leading-snug line-clamp-4">
                {questionText}
              </p>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => handleAnswerPrompt(item.id, questionText)}
                className="w-full rounded-full border border-white/40 bg-black/30 py-2 text-sm font-extrabold text-white backdrop-blur-xs hover:bg-[#FF5A36] hover:border-[#FF5A36] transition disabled:opacity-60"
              >
                {busyId === item.id
                  ? "..."
                  : lang === "ar"
                  ? "أجب"
                  : "Answer"}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
