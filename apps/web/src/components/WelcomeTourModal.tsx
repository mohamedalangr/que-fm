"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Flame,
  Link2,
  Mic,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

interface WelcomeTourModalProps {
  isOpen: boolean;
  username?: string | null;
  onClose: (markSeen: boolean) => void;
}

export function WelcomeTourModal({
  isOpen,
  username,
  onClose,
}: WelcomeTourModalProps) {
  const { lang } = useVoxaLang();
  const [step, setStep] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const isAr = lang === "ar";

  const steps = [
    {
      icon: Link2,
      badge: isAr ? "الخطوة 1 من 4" : "Step 1 of 4",
      title: isAr ? "شارك رابطك الشخصي" : "Share Your @username Link",
      description: isAr
        ? "انسخ رابطك الخاص وشاركه في قصص إنستغرام أو تيك توك أو واتساب ليبدأ أصدقاؤك بإرسال الأسئلة."
        : "Copy your personal Que.fm link and drop it on Instagram Stories, TikTok bio, or WhatsApp so friends can ask you anything.",
      canCopy: Boolean(username),
    },
    {
      icon: ShieldCheck,
      badge: isAr ? "الخطوة 2 من 4" : "Step 2 of 4",
      title: isAr
        ? "استقبل أسئلة مجهولة بأمان"
        : "Receive Safe Anonymous Questions",
      description: isAr
        ? "كل سؤال يمر عبر درع Vibe Shield الذكي لمنع السبام والإساءة قبل وصوله إلى صندوق الوارد الخاص بك."
        : "Every incoming question passes through Vibe Shield to filter out spam and bots before it ever reaches your Inbox.",
      canCopy: false,
    },
    {
      icon: Mic,
      badge: isAr ? "الخطوة 3 من 4" : "Step 3 of 4",
      title: isAr
        ? "أجب بصوتك أو نصاً أو بتصويت"
        : "Reply with Voice, Text, or Polls",
      description: isAr
        ? "أجب من صندوق الوارد بنص أو صورة أو تسجيل صوتي لمدة 15 ثانية، أو انشر خاطرة وتصويتاً مباشرة على الحائط."
        : "Answer from your Inbox with text, photos, or a 15-second voice note — or post Hot Takes and 2-Option Polls directly on the Wall.",
      canCopy: false,
    },
    {
      icon: Flame,
      badge: isAr ? "الخطوة 4 من 4" : "Step 4 of 4",
      title: isAr
        ? "اجمع عملات اللهب والسلسلة اليومية"
        : "Earn Flame Coins & Daily Streaks",
      description: isAr
        ? "تربح +25 عملة لهب مع كل إجابة لترقية ملفك على الحائط أو فتح الإجابات السرية وبناء سلسلتك اليومية."
        : "Earn +25 Flame Coins every time you answer to boost your profile on the Wall, unlock Secret Answers, and grow your streak.",
      canCopy: false,
    },
  ];

  const current = steps[step];
  const Icon = current.icon;
  const isLast = step === steps.length - 1;

  const handleCopy = () => {
    if (!username || typeof window === "undefined") return;
    navigator.clipboard
      ?.writeText(`${window.location.origin}/@${username}`)
      .catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      onClick={() => onClose(true)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? "rtl" : "ltr"}
        className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
      >
        <div className="flex items-center justify-between mb-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-[11px] font-bold text-[#FF5A36]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{current.badge}</span>
          </span>
          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Close tutorial"
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 flex flex-col items-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
            <Icon className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">{current.title}</h3>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {current.description}
          </p>

          {current.canCopy && username && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#FF5A36]" />
              )}
              <span>
                {copied
                  ? isAr
                    ? "تم نسخ الرابط"
                    : "Link Copied"
                  : `que.fm/@${username}`}
              </span>
            </button>
          )}
        </div>

        {/* Step Dots */}
        <div className="flex items-center justify-center gap-1.5 mb-5">
          {steps.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Go to step ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step ? "w-6 bg-[#FF5A36]" : "w-2 bg-slate-200"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAr ? "السابق" : "Back"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onClose(true)}
              className="rounded-full px-3 py-2 text-xs font-semibold text-slate-400 hover:text-slate-700 transition"
            >
              {isAr ? "تخطي" : "Skip"}
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={() => onClose(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#e94d2b] transition"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isAr ? "فهمت، لنبدأ!" : "Got it, let's go!"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#e94d2b] transition"
            >
              <span>{isAr ? "التالي" : "Next"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
