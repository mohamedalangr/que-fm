"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart2,
  CheckCircle2,
  Compass,
  EyeOff,
  Flame,
  Heart,
  Link2,
  Mic,
  Pause,
  Play,
  Share2,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { SupportFaqSection } from "@/components/SupportFaqSection";
import { MobileAppDownloadCard } from "@/components/MobileAppDownloadCard";
import { VerifiedBadge } from "@/components/QueBadges";

export default function StandaloneLandingPage() {
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const [claimHandle, setClaimHandle] = useState("");
  const [availability, setAvailability] = useState<{
    username: string;
    available: boolean;
    reason: string;
  } | null>(null);

  // Interactive Hero Preview State
  const [heroTab, setHeroTab] = useState<"voice" | "poll" | "story">("voice");
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [demoPollChoice, setDemoPollChoice] = useState<"a" | "b">("a");

  useEffect(() => {
    if (getStoredToken()) {
      router.replace("/wall");
    }
  }, [router]);

  useEffect(() => {
    if (!demoPlaying) return;
    const id = window.setInterval(() => {
      setDemoStep((prev) => {
        if (prev >= 14) {
          setDemoPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [demoPlaying]);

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
          <Link
            href="/wall"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900 transition"
          >
            <Compass className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>{lang === "ar" ? "تصفح الحائط" : "Explore Wall"}</span>
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900 transition"
          >
            {lang === "en" ? "عربي" : "EN"}
          </button>
          <Link
            href="/login"
            className="rounded-full px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            {t.login}
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-[#FF5A36] px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            {t.signup}
          </Link>
        </div>
      </header>

      {/* Flagship Split Hero Section */}
      <section className="relative mx-auto w-full max-w-5xl px-0 sm:px-2 pt-8 pb-10 sm:pt-12 sm:pb-14">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Column: Headline + Claim Bar */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-start animate-voxa-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A36]" />
              <span>{t.landingBadge}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 leading-[1.08]">
              {t.landingTitlePart1}{" "}
              <span className="text-[#FF5A36]">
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
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white p-2 shadow-lg shadow-slate-900/5 focus-within:border-[#FF5A36] transition"
              >
                <div className="flex flex-1 items-center px-3 py-2" dir="ltr">
                  <span className="text-base font-bold text-slate-400 select-none">
                    que.fm/@
                  </span>
                  <input
                    type="text"
                    value={claimHandle}
                    onChange={(e) => setClaimHandle(e.target.value)}
                    placeholder="yourname"
                    className="w-full bg-transparent text-base font-bold text-slate-900 placeholder-slate-300 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5A36] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#e94d2b] active:scale-[0.99] transition shrink-0"
                >
                  <span>{t.getStarted}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {availability && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${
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

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-1 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{lang === "ar" ? "مجاني 100%" : "100% Free"}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>{lang === "ar" ? "بدون بوتات" : "Zero Bots"}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mic className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>
                    {lang === "ar" ? "ردود صوتية 15ث" : "15s Voice Replies"}
                  </span>
                </span>
                <Link
                  href="/wall"
                  className="text-[#FF5A36] hover:underline font-bold"
                >
                  {lang === "ar" ? "تصفح الحائط ←" : "Explore Wall →"}
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Multi-Mode Q&A Card Preview */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-sm space-y-2.5">
              {/* Interactive Preview Mode Switcher */}
              <div className="flex items-center justify-center gap-1 rounded-2xl border border-slate-200/80 bg-white/80 p-1 shadow-2xs">
                {(
                  [
                    {
                      id: "voice",
                      label: lang === "ar" ? "رد صوتي" : "Voice Reply",
                      icon: Mic,
                    },
                    {
                      id: "poll",
                      label: lang === "ar" ? "تصويت" : "Live Poll",
                      icon: BarChart2,
                    },
                    {
                      id: "story",
                      label: lang === "ar" ? "بطاقة ستوري" : "Story Card",
                      icon: Share2,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = heroTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHeroTab(tab.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? "bg-slate-900 text-white shadow-2xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/5">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[10px] font-semibold text-white">
                    <EyeOff className="h-3 w-3 text-slate-300" />
                    <span>
                      {lang === "ar" ? "سؤال مجهول" : "Anonymous Ask"}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#FF5A36]">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Vibe Shield</span>
                  </span>
                </div>

                {heroTab === "voice" && (
                  <>
                    <p className="text-sm font-bold text-slate-900 leading-snug mb-4">
                      {lang === "ar"
                        ? "ما هو أجرأ قرار اتخذته هذه السنة ولا أحد يعرف عنه؟"
                        : "What’s the boldest decision you made this year that nobody knows about?"}
                    </p>

                    <div className="flex items-center gap-2.5 mb-3">
                      <img
                        src="/voxa-mark.svg"
                        alt="Que.fm Creator"
                        className="h-9 w-9 rounded-full shadow-xs"
                      />
                      <div>
                        <div className="flex items-center gap-1 text-xs font-bold text-slate-900">
                          <span>@layla</span>
                          <VerifiedBadge size="sm" />
                        </div>
                        <div className="text-[10px] font-medium text-slate-400">
                          {lang === "ar"
                            ? "الآن • ملاحظة صوتية 12ث"
                            : "Just now • 12s Voice Note"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playVoxaSfx("chime");
                        setDemoPlaying((p) => !p);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl bg-[#FF5A36] px-4 py-3 text-white shadow-sm hover:bg-[#e94d2b] transition"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#FF5A36]">
                        {demoPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current ms-0.5" />
                        )}
                      </span>
                      <span className="flex flex-1 items-center gap-1 h-7">
                        {[35, 70, 50, 95, 65, 85, 45, 90, 60, 40, 80, 55, 75, 40].map(
                          (h, i) => (
                            <span
                              key={i}
                              style={{ height: `${h}%` }}
                              className={`flex-1 rounded-full transition-opacity ${
                                demoPlaying && i <= demoStep
                                  ? "bg-white"
                                  : "bg-white/55"
                              }`}
                            />
                          )
                        )}
                      </span>
                      <span className="font-mono text-[11px] font-bold">
                        0:{String(demoPlaying ? Math.min(12, demoStep) : 12).padStart(2, "0")}
                      </span>
                    </button>
                  </>
                )}

                {heroTab === "poll" && (
                  <>
                    <p className="text-sm font-bold text-slate-900 leading-snug mb-3.5">
                      {lang === "ar"
                        ? "السهر للعمل ليلاً أم الاستيقاظ مبكراً — أيهما تفضل؟"
                        : "Late-night deep work vs early-morning focus — which wins?"}
                    </p>
                    <div className="space-y-2 mb-2">
                      {(
                        [
                          {
                            id: "a",
                            label:
                              lang === "ar" ? "السهر ليلاً" : "Late-night flow",
                            pct: demoPollChoice === "a" ? 68 : 64,
                          },
                          {
                            id: "b",
                            label:
                              lang === "ar"
                                ? "الصباح الباكر"
                                : "Early-morning focus",
                            pct: demoPollChoice === "a" ? 32 : 36,
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            playVoxaSfx("pop");
                            setDemoPollChoice(opt.id);
                          }}
                          className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between transition ${
                            demoPollChoice === opt.id
                              ? "border-[#FF5A36] bg-orange-50/50 text-slate-900"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="font-bold text-[#FF5A36]">
                            {opt.pct}%
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {heroTab === "story" && (
                  <div className="rounded-2xl bg-slate-900 p-4 text-center text-white space-y-2.5">
                    <div className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-orange-300">
                      <span>que.fm/@layla</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-200">
                      {lang === "ar"
                        ? "اسألني أي شيء بهوية مجهولة — سأرد بصوتي!"
                        : "Ask me anything anonymously — replying with voice notes!"}
                    </p>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-3.5 py-1.5 text-[11px] font-bold text-white">
                      <Link2 className="h-3 w-3" />
                      <span>
                        {lang === "ar"
                          ? "جاهزة لستوري إنستغرام وتيك توك"
                          : "Ready for IG & TikTok Stories"}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span className="inline-flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" />
                      128
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-amber-500" />
                      42
                    </span>
                  </span>
                  <Link
                    href="/signup"
                    className="text-[#FF5A36] font-bold hover:underline"
                  >
                    {lang === "ar" ? "جرّبها الآن ←" : "Try yours →"}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Minimal 3-Step "How Que.fm Works" Flow Strip */}
        <div className="mt-12 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x sm:rtl:divide-x-reverse divide-slate-100">
            {[
              {
                step: "1",
                title:
                  lang === "ar"
                    ? "احجز رابطك que.fm/@you"
                    : "Claim que.fm/@you",
                desc:
                  lang === "ar"
                    ? "أنشئ صفحتك الشخصية في أقل من 15 ثانية."
                    : "Set up your personal Q&A profile in 15 seconds.",
              },
              {
                step: "2",
                title:
                  lang === "ar"
                    ? "شاركه في ستوري إنستغرام أو واتساب"
                    : "Drop it on your Story or Bio",
                desc:
                  lang === "ar"
                    ? "استقبل أسئلة صريحة بهوية مجهولة أو علنية."
                    : "Friends ask anonymously or openly in one tap.",
              },
              {
                step: "3",
                title:
                  lang === "ar"
                    ? "رد بصوتك أو بنص أو بتصويت"
                    : "Reply with Voice, Text, or Polls",
                desc:
                  lang === "ar"
                    ? "انشر إجاباتك على حائطك وشاركها كبطاقة ستوري."
                    : "Share sleek 9:16 Story Cards back to your followers.",
              },
            ].map((item, idx) => (
              <div
                key={item.step}
                className={`flex items-start gap-3 ${
                  idx > 0 ? "pt-3 sm:pt-0 sm:ps-5" : ""
                }`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                  {item.step}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {item.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Platform Rules & How to Use Que.fm */}
        <div className="mt-6 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                {lang === "ar"
                  ? "قواعد المنصة وكيفية الاستخدام"
                  : "Platform Rules & How to Use Que.fm"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "ar"
                  ? "مجتمع صريح وآمن للأسئلة المجهولة والردود الصوتية."
                  : "Simple guidelines to keep Que.fm honest, fun, and safe for everyone."}
              </p>
            </div>
            <Link
              href="/policies"
              className="text-xs font-semibold text-[#FF5A36] hover:underline"
            >
              {lang === "ar" ? "اقرأ السياسات الكاملة ←" : "Read Full Policies →"}
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <div className="text-xs font-bold text-slate-900">
                {lang === "ar"
                  ? "1. خصوصية مع حماية كاملة"
                  : "1. Safe Anonymity"}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {lang === "ar"
                  ? "الأسئلة المجهولة لا تكشف هويتك، لكن درع Vibe Shield يمنع السبام والإساءة تلقائياً."
                  : "Anonymous asks never expose your identity, while Vibe Shield blocks spam and harassment automatically."}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <div className="text-xs font-bold text-slate-900">
                {lang === "ar"
                  ? "2. تحكّم كامل لصانع المحتوى"
                  : "2. You Own Your Inbox"}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {lang === "ar"
                  ? "تظهر الإجابات فقط عندما تختار الرد عليها، ويمكنك أرشفة أو حظر أي مرسل بنقرة."
                  : "Questions stay private in your Inbox until you reply. Archive or block any sender in one tap."}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-1">
              <div className="text-xs font-bold text-slate-900">
                {lang === "ar"
                  ? "3. احترم المجتمع"
                  : "3. Respect the Community"}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {lang === "ar"
                  ? "ممنوع التنمر أو الانتحال أو نشر الروابط الضارة؛ المخالفات تُراجع فوراً."
                  : "No harassment, impersonation, or spam links. Reported accounts are reviewed and suspended."}
              </p>
            </div>
          </div>
        </div>

        {/* Core Platform Pillars */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
              <Mic className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF5A36] mb-1">
              01 · {lang === "ar" ? "الصوت والنص" : "Voice & Text"}
            </div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              {t.feat1Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat1Desc}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 mb-1">
              02 · {lang === "ar" ? "أمان ذكي" : "Smart Safety"}
            </div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              {t.feat2Title}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.feat2Desc}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs voxa-card-hover">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 mb-1">
              03 · {lang === "ar" ? "مشاركة فورية" : "Instant Share"}
            </div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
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
          <span className="font-bold text-slate-900">
            que<span className="text-[#FF5A36]">.fm</span>
          </span>{" "}
          © 2026 · {t.landingBadge}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5 font-semibold text-slate-500">
          <Link href="/wall" className="hover:text-[#FF5A36]">
            {lang === "ar" ? "الحائط العام" : "Explore Wall"}
          </Link>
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
