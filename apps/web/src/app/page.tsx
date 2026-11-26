"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  MessageCircleQuestion,
  Mic,
  Share2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useVoxaLang } from "@/lib/i18n";

export default function StandaloneLandingPage() {
  const router = useRouter();
  const { lang, toggleLang } = useVoxaLang();
  const [claimHandle, setClaimHandle] = useState("");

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
      {/* Clean Minimal Landing Header: Only Logo + Log in + Sign up (No Settings, No Inbox, No App Bars) */}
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
            {lang === "ar" ? "تسجيل الدخول" : "Log in"}
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-[#FF5A36] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            {lang === "ar" ? "إنشاء حساب" : "Sign up"}
          </Link>
        </div>
      </header>

      {/* Center Standalone Hero Section */}
      <div className="my-auto py-12 sm:py-16 text-center max-w-2xl mx-auto space-y-7">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-4 py-1.5 text-xs font-extrabold text-[#FF5A36]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>ASK. VOICE. REPEAT. ANONYMOUSLY.</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-900 leading-[1.08]">
          Curious what people{" "}
          <span className="text-[#FF5A36]">really want to ask</span> you?
        </h1>

        <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto">
          Create your personal{" "}
          <strong className="text-slate-900">voxa.fm/@username</strong> link in
          seconds. Share it on Instagram, TikTok, or WhatsApp, and reply with{" "}
          <strong className="text-slate-900">
            text, photos, or 15-second voice notes
          </strong>
          .
        </p>

        {/* Claim Your Link Bar -> Redirects to /signup */}
        <form
          onSubmit={handleClaimSubmit}
          className="mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 rounded-3xl border-2 border-slate-200 bg-white p-2 shadow-lg focus-within:border-[#FF5A36] transition max-w-lg"
        >
          <div className="flex flex-1 items-center px-3.5 py-2">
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
            <span>Get Started</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="flex items-center justify-center gap-4 text-xs font-bold text-slate-500">
          <span>Already have an account?</span>
          <Link
            href="/login"
            className="text-[#FF5A36] underline hover:text-[#e94d2b]"
          >
            Log in here →
          </Link>
        </div>

        {/* 3 Clean Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-left">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <Mic className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              15s Voice & Photo Replies
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Answer questions with your real voice waveform, photos, or text.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              Zero Fake Bots
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Our Smart Vibe Shield blocks spam bots & harassment before they
              reach your inbox.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <Share2 className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              1-Tap Story Cards
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Share vertical 9:16 Q&A cards directly to Instagram Stories,
              TikTok & WhatsApp.
            </p>
          </div>
        </div>
      </div>

      {/* Minimal Landing Footer */}
      <footer className="border-t border-slate-200/80 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          <span className="font-black text-slate-900">
            voxa<span className="text-[#FF5A36]">.fm</span>
          </span>{" "}
          © 2026 • Ask. Voice. Repeat.
        </div>
        <div className="flex items-center gap-5 font-bold text-slate-500">
          <Link href="/login" className="hover:text-[#FF5A36]">
            Log in
          </Link>
          <Link href="/signup" className="hover:text-[#FF5A36]">
            Sign up
          </Link>
        </div>
      </footer>
    </div>
  );
}
