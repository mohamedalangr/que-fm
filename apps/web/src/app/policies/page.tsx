"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Flame, Globe, Lock, ShieldCheck } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";
import { VerifiedBadge } from "@/components/QueBadges";

export default function PoliciesPage() {
  const { lang, toggleLang } = useVoxaLang();
  const isAr = lang === "ar";

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-500 hover:text-[#FF5A36] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isAr ? "العودة للرئيسية" : "Back to Home"}</span>
        </Link>
        <button
          type="button"
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:border-[#FF5A36] transition"
        >
          <Globe className="h-3.5 w-3.5 text-[#FF5A36]" />
          <span>{isAr ? "EN" : "عربي"}</span>
        </button>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            {isAr ? "سياسات ومعايير منصة Que.fm" : "Que.fm Policies & Guidelines"}
          </h1>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {isAr
              ? "الشفافية، الخصوصية، ومعايير شارة التوثيق الرسمية."
              : "Transparency, privacy, safety rules, and official Verified Seal criteria."}
          </p>
        </div>

        {/* 1. Privacy & Anonymity */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Lock className="h-4 w-4 text-[#FF5A36]" />
            <span>
              {isAr ? "1. سياسة الخصوصية والمجهولية" : "1. Privacy & Anonymity Policy"}
            </span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "الأسئلة المجهولة لا تكشف هوية المرسل لصاحب الحساب. كما تظهر قائمة المتابعين لصاحب الحساب فقط ولا يراها الزوار، ولا يتم بيع أو مشاركة بريدك الإلكتروني أو بيانات حسابك مع أي طرف ثالث."
              : "Anonymous questions never reveal the sender's identity to creators. Your followers list is visible only to you (the account owner) and never shown to visitors, and your personal email or account data is never sold or shared."}
          </p>
        </section>

        {/* 2. Safety & Vibe Shield */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>
              {isAr
                ? "2. معايير المجتمع ودرع Vibe Shield"
                : "2. Community Safety & Zero-Bot Rules"}
            </span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "يُمنع التنمر، السبام، أو الحسابات الوهمية. يمر كل سؤال عبر درع Vibe Shield الذكي، وتتم مراجعة البلاغات يومياً من فريق الإدارة مع إمكانية إيقاف الحسابات المخالفة."
              : "Harassment, hate speech, spam bots, and impersonation are strictly prohibited. Every incoming question passes through Smart Vibe Shield, and reported content is reviewed by our Admin Controller team."}
          </p>
        </section>

        {/* 3. Verified Seal Criteria */}
        <section className="space-y-2.5 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <VerifiedBadge size="sm" />
            <span>
              {isAr
                ? "3. معايير شارة التوثيق الرسمية"
                : "3. Official Verified Seal Criteria"}
            </span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "لضمان مصداقية شارة التوثيق، يجب إكمال جميع الأهداف الأربعة التالية قبل فتح زر طلب التوثيق في الإعدادات:"
              : "To keep Verified Seals meaningful and spam-free, accounts must complete all 4 milestones before unlocking the verification request form in Settings:"}
          </p>
          <ul className="grid sm:grid-cols-2 gap-2 text-xs font-bold text-slate-700">
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              {isAr
                ? "1. ملف مكتمل (نبذة من 10 أحرف فأكثر)"
                : "1. Complete Profile (Bio 10+ characters)"}
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              {isAr
                ? "2. تفاعل نشط (10 إجابات منشورة فأكثر)"
                : "2. Active Creator (10+ Published Answers)"}
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              {isAr
                ? "3. محبة المجتمع (25 إعجاباً أو 5 متابعين)"
                : "3. Community Love (25+ Likes or 5+ Followers)"}
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              {isAr
                ? "4. استمرارية (سلسلة 3 أيام و200 عملة لهب)"
                : "4. Consistency (3+ Day Streak & 200+ Flame Coins)"}
            </li>
          </ul>
        </section>

        {/* 4. Flame Coins Economy */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Flame className="h-4 w-4 text-[#FF5A36]" />
            <span>
              {isAr ? "4. نظام عملات Flame Coins" : "4. Flame Coins Economy"}
            </span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "اكسب العملات مجاناً عبر الإجابة على الأسئلة (+25 عملة) وتسجيل الدخول اليومي (+15 عملة)، واستخدمها في VIP Super Ask (25 عملة) أو فتح الإجابات السرية (50 عملة)."
              : "Earn free Flame Coins by answering questions (+25 Coins) and daily check-ins (+15 Coins). Spend them on VIP Super Asks (25 Coins), Wall VIP Boosts (50 Coins), or unlocking Secret Answers (50 Coins)."}
          </p>
        </section>
      </div>
    </div>
  );
}
