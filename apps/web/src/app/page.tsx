"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  MessageCircleQuestion,
  Mic,
  Share2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { SupportFaqSection } from "@/components/SupportFaqSection";
import { MobileAppDownloadCard } from "@/components/MobileAppDownloadCard";

export default function StandaloneLandingPage() {
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const [claimHandle, setClaimHandle] = useState("");
  const [availability, setAvailability] = useState<{
    username: string;
    available: boolean;
    reason: string;
  } | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      router.replace("/wall");
    }
  }, [router]);

  useEffect(() => {
    const cleaned = claimHandle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");
    if (cleaned.length < 3) {
      setAvailability(null);
      return;
    }
    const timer = setTimeout(() => {
      voxaApi
        .checkUsernameAvailability(cleaned)
        .then(setAvailability)
        .catch(() => setAvailability(null));
    }, 220);
    return () => clearTimeout(timer);
  }, [claimHandle]);

  const handleClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = claimHandle
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");
    if (cleaned) {
      router.push(`/signup?username=${encodeURIComponent(cleaned)}`);
    } else {
      router.push("/signup");
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between py-2">
      {/* Clean Minimal Landing Header */}
      <header className="flex items-center justify-between gap-2 py-3 sm:py-4 border-b border-slate-200/80">
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <img
            src="/voxa-mark.svg"
            alt="Que.fm logo"
            className="h-9 w-9 sm:h-10 sm:w-10 rounded-2xl shadow-md shadow-flame/25"
          />
          <span className="text-xl sm:text-2xl font-black tracking-tight text-ink">
            que<span className="text-flame">.fm</span>
          </span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-black text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
          >
            {lang === "en" ? "🌐 عربي" : "🌐 EN"}
          </button>
          <Link
            href="/login"
            className="rounded-full px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            {t.login}
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-[#FF5A36] px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            {t.signup}
          </Link>
        </div>
      </header>

      {/* Flagship Split Hero Section */}
      <section className="relative mx-auto w-full max-w-5xl px-0 sm:px-2 pt-8 pb-10 sm:pt-14 sm:pb-16">
        <div className="pointer-events-none absolute -top-10 left-1/2 -z-10 h-72 w-72 -translate-x-1/2 rounded-full bg-[#FF5A36]/15 blur-3xl" />

        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Column: Headline + Claim Bar */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-start animate-voxa-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50/90 px-4 py-1.5 text-xs font-extrabold text-[#FF5A36] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t.landingBadge}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-[1.06]">
              {t.landingTitlePart1}{" "}
              <span className="bg-gradient-to-r from-[#FF5A36] to-[#FF2E63] bg-clip-text text-transparent">
                {t.landingTitleHighlight}
              </span>{" "}
              {t.landingTitlePart2}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
              {t.landingSubtitle}
            </p>

            {/* Claim Your Link Bar with Live Username Availability Checker */}
            <div className="max-w-lg mx-auto lg:mx-0 space-y-2.5">
              <form
                onSubmit={handleClaimSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-3xl border-2 border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/5 focus-within:border-[#FF5A36] transition"
              >
                <div className="flex flex-1 items-center px-3.5 py-2" dir="ltr">
                  <span className="text-base font-extrabold text-slate-400 select-none">
                    que.fm/@
                  </span>
                  <input
                    type="text"
                    value={claimHandle}
                    onChange={(e) => setClaimHandle(e.target.value)}
                    placeholder="yourname"
                    className="w-full bg-transparent text-base font-black text-slate-900 placeholder-slate-300 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF5A36] to-[#FF2E63] px-6 py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/30 hover:opacity-95 transition shrink-0"
                >
                  <span>{t.getStarted}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {availability && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold ${
                    availability.available
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {availability.available ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        que.fm/@{availability.username}{" "}
                        {lang === "ar" ? "متاح للحجز!" : "is available!"}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                      <span>{availability.reason}</span>
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-1 text-xs font-bold text-slate-500">
                <span>✓ {lang === "ar" ? "مجاني 100%" : "100% Free"}</span>
                <span>🛡️ {lang === "ar" ? "بدون بوتات" : "Zero Bots"}</span>
                <span>🎙️ {lang === "ar" ? "ردود صوتية 15ث" : "15s Voice Replies"}</span>
                <Link
                  href="/login"
                  className="text-[#FF5A36] underline hover:text-[#e94d2b]"
                >
                  {t.loginHere}
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Live Interactive Q&A Card Preview */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/10 voxa-card-hover">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[10px] font-black text-white">
                  🕵️ {lang === "ar" ? "سؤال مجهول" : "Anonymous Ask"}
                </span>
                <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF5A36]">
                  🛡️ Vibe Shield ✓
                </span>
              </div>

              <p className="text-sm font-black text-slate-900 leading-snug mb-4">
                {lang === "ar"
                  ? "ما هو أفضل قرار اتخذته هذه السنة ولا أحد يعرف عنه؟ 👀"
                  : "What’s the boldest decision you made this year that nobody knows about? 👀"}
              </p>

              <div className="flex items-center gap-2.5 mb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#FF5A36] to-[#FF2E63] text-sm font-black text-white">
                  V
                </div>
                <div>
                  <div className="flex items-center gap-1 text-xs font-black text-slate-900">
                    <span>Que.fm Creator</span>
                    <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-sky-500 text-[9px] text-white">
                      ✓
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400">
                    Just now • 15s Voice Note
                  </div>
                </div>
              </div>

              {/* Stylized 15s Voice Waveform Preview */}
              <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#FF5A36] to-[#FF2E63] px-4 py-3 text-white shadow-md">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#FF5A36] font-black text-xs">
                  ▶
                </div>
                <div className="flex flex-1 items-center gap-1 h-7">
                  {[35, 70, 50, 95, 65, 85, 45, 90, 60, 40, 80, 55, 75, 40].map(
                    (h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}%` }}
                        className="flex-1 rounded-full bg-white/85"
                      />
                    )
                  )}
                </div>
                <span className="font-mono text-[11px] font-extrabold">0:12</span>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] font-bold text-slate-400">
                <span>❤️ 128 • 🔥 42 • 😂 19</span>
                <span className="text-[#FF5A36]">Share Story →</span>
              </div>
            </div>
          </div>
        </div>

        {/* How It Works 3-Step Strip */}
        <div className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 text-start">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
              <Mic className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-black uppercase tracking-wider text-[#FF5A36] mb-1">
              01 • {lang === "ar" ? "الصوت والنص" : "Voice & Text"}
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat1Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat1Desc}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-600 mb-1">
              02 • {lang === "ar" ? "أمان ذكي" : "Smart Safety"}
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat2Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat2Desc}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-[#FF2E63]">
              <Share2 className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-black uppercase tracking-wider text-[#FF2E63] mb-1">
              03 • {lang === "ar" ? "مشاركة فورية" : "Instant Share"}
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat3Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat3Desc}
            </p>
          </div>
        </div>
      </section>

      {/* Android App Download & Auto-Updating Latest QR Code */}
      <MobileAppDownloadCard />

      {/* FAQ & Guest/User Support Inquiry Section */}
      <SupportFaqSection />

      {/* Minimal Landing Footer */}
      <footer className="border-t border-slate-200/80 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          <span className="font-black text-slate-900">
            que<span className="text-[#FF5A36]">.fm</span>
          </span>{" "}
          © 2026 • {t.landingBadge}
        </div>
        <div className="flex items-center gap-5 font-bold text-slate-500">
          <Link href="/policies" className="hover:text-[#FF5A36]">
            {lang === "ar" ? "السياسات والشروط" : "Policies & Rules"}
          </Link>
          <Link href="/login" className="hover:text-[#FF5A36]">
            {t.login}
          </Link>
          <Link href="/signup" className="hover:text-[#FF5A36]">
            {t.signup}
          </Link>
        </div>
      </footer>
    </div>
  );
}
