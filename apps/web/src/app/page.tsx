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
import { voxaApi } from "@/lib/api";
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
      <header className="flex items-center justify-between py-4 border-b border-slate-200/80">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF5A36] text-white shadow-md shadow-[#FF5A36]/25">
            <MessageCircleQuestion className="h-5 w-5" />
          </div>
          <span className="text-2xl font-black tracking-tight text-slate-900">
            voxa<span className="text-[#FF5A36]">.fm</span>
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
          >
            {lang === "en" ? "🌐 عربي" : "🌐 EN"}
          </button>
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            {t.login}
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-[#FF5A36] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            {t.signup}
          </Link>
        </div>
      </header>

      {/* Center Standalone Hero Section */}
      <div className="my-auto py-12 sm:py-16 text-center max-w-2xl mx-auto space-y-6 animate-voxa-fade-up">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-4 py-1.5 text-xs font-extrabold text-[#FF5A36]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{t.landingBadge}</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-900 leading-[1.08]">
          {t.landingTitlePart1}{" "}
          <span className="text-[#FF5A36]">{t.landingTitleHighlight}</span>{" "}
          {t.landingTitlePart2}
        </h1>

        <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto">
          {t.landingSubtitle}
        </p>

        {/* Claim Your Link Bar with Live Username Availability Checker */}
        <div className="max-w-lg mx-auto space-y-2">
          <form
            onSubmit={handleClaimSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-3xl border-2 border-slate-200 bg-white p-2 shadow-lg focus-within:border-[#FF5A36] transition"
          >
            <div className="flex flex-1 items-center px-3.5 py-2" dir="ltr">
              <span className="text-base font-extrabold text-slate-400 select-none">
                voxa.fm/@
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
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] px-6 py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] transition shrink-0"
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
                    voxa.fm/@{availability.username}{" "}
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
        </div>

        <div className="flex items-center justify-center gap-3 text-xs font-bold text-slate-500">
          <span>{t.alreadyHaveAccount}</span>
          <Link
            href="/login"
            className="text-[#FF5A36] underline hover:text-[#e94d2b]"
          >
            {t.loginHere}
          </Link>
        </div>

        {/* 3 Clean Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 text-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <Mic className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat1Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat1Desc}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat2Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat2Desc}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <Share2 className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t.feat3Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat3Desc}
            </p>
          </div>
        </div>
      </div>

      {/* Android App Download & Auto-Updating Latest QR Code */}
      <MobileAppDownloadCard />

      {/* FAQ & Guest/User Support Inquiry Section */}
      <SupportFaqSection />

      {/* Minimal Landing Footer */}
      <footer className="border-t border-slate-200/80 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          <span className="font-black text-slate-900">
            voxa<span className="text-[#FF5A36]">.fm</span>
          </span>{" "}
          © 2026 • {t.landingBadge}
        </div>
        <div className="flex items-center gap-5 font-bold text-slate-500">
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
