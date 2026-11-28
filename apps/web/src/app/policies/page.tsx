"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Flame, ShieldCheck, Lock } from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

export default function PoliciesPage() {
  const { lang, toggleLang } = useVoxaLang();
  const isAr = lang === "ar";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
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
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-black text-slate-700"
        >
          {isAr ? "🌐 EN" : "🌐 عربي"}
        </button>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            {isAr ? "سياسات ومعايير منصة Voxa.fm" : "Voxa.fm Policies & Guidelines"}
          </h1>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {isAr
              ? "الشفافية، الخصوصية، ومعايير شارة التوثيق الرسمية."
              : "Transparency, privacy, safety rules, and official Verified Badge criteria."}
          </p>
        </div>

        {/* 1. Privacy & Anonymity */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Lock className="h-4 w-4 text-[#FF5A36]" />
            <span>{isAr ? "1. سياسة الخصوصية والمجهولية" : "1. Privacy & Anonymity Policy"}</span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "الأسئلة المجهولة لا تكشف هوية المرسل لصاحب الحساب. كما تبقى قائمة المتابعين خاصة بصاحب الحساب فقط، ولا يتم مشاركة بياناتك الشخصية مع أي طرف ثالث."
              : "Anonymous questions never reveal the sender's identity to creators. Your followers list remains private, and your personal email or account data is never sold or shared with third parties."}
          </p>
        </section>

        {/* 2. Safety & Vibe Shield */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>{isAr ? "2. معايير المجتمع ودرع Vibe Shield" : "2. Community Safety & Zero-Bot Rules"}</span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "يُمنع التنمر، السبام، أو الحسابات الوهمية. يمر كل سؤال عبر درع Vibe Shield الذكي، وتتم مراجعة البلاغات يومياً من فريق الإدارة مع إمكانية إيقاف الحسابات المخالفة."
              : "Harassment, hate speech, spam bots, and impersonation are strictly prohibited. Every incoming question passes through Smart Vibe Shield, and reported content is reviewed by our Admin Controller team."}
          </p>
        </section>

        {/* 3. Verified Badge Criteria */}
        <section className="space-y-2.5 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-sky-500" />
            <span>{isAr ? "3. شروط شارة التوثيق الزرقاء ✓" : "3. Verified Profile Badge (✓) Criteria"}</span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "لضمان مصداقية شارة التوثيق، يجب إكمال جميع الأهداف الأربعة التالية قبل فتح زر طلب التوثيق في الإعدادات:"
              : "To keep Verified Badges meaningful and spam-free, accounts must complete all 4 milestones before unlocking the verification request form in Settings:"}
          </p>
          <ul className="grid sm:grid-cols-2 gap-2 text-xs font-bold text-slate-700">
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              1. Complete Profile (Bio 10+ characters)
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              2. Active Creator (10+ Published Answers)
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              3. Community Love (25+ Likes or 5+ Followers)
            </li>
            <li className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              4. Consistency (3+ Day Streak &amp; 200+ 🔥 Coins)
            </li>
          </ul>
        </section>

        {/* 4. Flame Coins Economy */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Flame className="h-4 w-4 text-[#FF5A36]" />
            <span>{isAr ? "4. نظام عملات Flame Coins 🔥" : "4. Flame Coins (🔥) Economy"}</span>
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {isAr
              ? "اكسب العملات مجاناً عبر تسجيل الدخول اليومي (+15 🔥) والمشاركة في التحديات الأسبوعية (+25 🔥)، واستخدمها في VIP Super Ask (25 🔥) أو ترقية حسابك على الحائط (50 🔥)."
              : "Earn free Flame Coins via Daily Check-In (+15 🔥) and Weekly Challenges (+25 🔥). Spend them on VIP Super Asks (25 🔥), Wall VIP Boosts (50 🔥), or unlocking Secret Answers (50 🔥)."}
          </p>
        </section>
      </div>
    </div>
  );
}
