"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  QACardItem,
  TopQuestionCard,
  UserPublicProfile,
} from "@voxa/shared";
import {
  Bookmark,
  Dices,
  Flame,
  Gift,
  Hash,
  Image as ImageIcon,
  Search,
  Send,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { getStoredToken, setStoredAuth, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { VoiceRecorderStudio } from "@/components/VoiceRecorderStudio";

const WHEEL_CHALLENGES = [
  {
    category: "🌶️ Spicy Truth",
    prompt: "What is the biggest lie you ever told to get out of plans?",
  },
  {
    category: "🎙️ 15s Voice Dare",
    prompt: "Record a 15-second voice note doing your best movie trailer voice!",
  },
  {
    category: "🔥 Unpopular Opinion",
    prompt: "What is something everyone pretends to like, but secretly hates?",
  },
  {
    category: "🌙 Late Night Confession",
    prompt: "What is a memory from this year you wish you could replay?",
  },
  {
    category: "❤️❤️ Versus Challenge",
    prompt: "Know the future 10 years ahead vs Change one decision from the past?",
  },
];

export function WallView() {
  const { lang, t } = useVoxaLang();
  const [creators, setCreators] = useState<UserPublicProfile[]>([]);
  const [topQuestions, setTopQuestions] = useState<TopQuestionCard[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [activeTab, setActiveTab] = useState<
    "discover" | "voice" | "following" | "saved"
  >("discover");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [wallSearchQuery, setWallSearchQuery] = useState<string>("");
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("voxa_onboarding_dismissed") !== "1";
  });
  const [copiedMyLink, setCopiedMyLink] = useState(false);
  const [hideTopQuestions, setHideTopQuestions] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("voxa_hide_top_q") === "1";
  });
  const [weeklyChallenge, setWeeklyChallenge] = useState<{
    active: boolean;
    title: string;
    prompt: string;
    reward_coins: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [storyCardItem, setStoryCardItem] = useState<QACardItem | null>(null);

  // Feature 5: Spin the Q&A Wheel State
  const [spinningWheel, setSpinningWheel] = useState(false);
  const [wheelChallenge, setWheelChallenge] = useState<{
    category: string;
    prompt: string;
  } | null>(null);
  const [boostMsg, setBoostMsg] = useState<string | null>(null);

  const [activeTopPrompt, setActiveTopPrompt] =
    useState<TopQuestionCard | null>(null);
  const [topAnswerText, setTopAnswerText] = useState("");
  const [topPhotoUrl, setTopPhotoUrl] = useState("");
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [topVoice, setTopVoice] = useState<{
    audioBase64: string;
    durationSec: number;
    peaks: number[];
    fileExt: string;
  } | null>(null);
  const [postingTop, setPostingTop] = useState(false);

  const loadWallData = async (
    tab: "discover" | "voice" | "following" | "saved",
    topic = selectedTopic,
    query = wallSearchQuery
  ) => {
    setLoading(true);
    try {
      const [usersData, topQData, feedData] = await Promise.all([
        voxaApi.listCreators(),
        voxaApi.getTopQuestions(),
        voxaApi.getFeed(
          tab,
          topic !== "all" ? topic : undefined,
          query.trim() || undefined
        ),
      ]);
      setCreators(usersData);
      setTopQuestions(topQData);
      setFeed(feedData);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    voxaApi
      .getWeeklyChallenge()
      .then((res) => {
        if (res.active && res.prompt) setWeeklyChallenge(res);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadWallData(activeTab, selectedTopic, wallSearchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [activeTab, selectedTopic, wallSearchQuery]);

  const handlePublishTopQuestionAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopPrompt) return;
    if (!topAnswerText.trim() && !topVoice && !topPhotoUrl.trim()) return;

    setPostingTop(true);
    try {
      if (!getStoredToken()) {
        window.location.href = "/login";
        return;
      }

      let audioUrl: string | null = null;
      let audioDur: number | null = null;
      if (topVoice) {
        const up = await voxaApi.uploadAudioBase64(
          topVoice.audioBase64,
          topVoice.fileExt,
          topVoice.durationSec
        );
        audioUrl = up.audio_url;
        audioDur = up.duration_sec;
      }

      const created = await voxaApi.answerDirectPrompt({
        prompt_body: activeTopPrompt.prompt_body,
        text_body: topAnswerText.trim() || null,
        photo_url: topPhotoUrl.trim() || null,
        audio_url: audioUrl,
        audio_duration_sec: audioDur,
        waveform_peaks: topVoice?.peaks,
      });

      setFeed((prev) => [created, ...prev]);
      setActiveTopPrompt(null);
      setTopAnswerText("");
      setTopPhotoUrl("");
      setTopVoice(null);
    } catch {
      // ignore
    } finally {
      setPostingTop(false);
    }
  };

  const handleSpinWheel = () => {
    playVoxaSfx("spin");
    setSpinningWheel(true);
    let ticks = 0;
    const interval = setInterval(() => {
      ticks += 1;
      setWheelChallenge(
        WHEEL_CHALLENGES[Math.floor(Math.random() * WHEEL_CHALLENGES.length)]
      );
      if (ticks >= 8) {
        clearInterval(interval);
        setSpinningWheel(false);
        playVoxaSfx("success");
      }
    }, 90);
  };

  const handleDailyClaim = async () => {
    setClaimingDaily(true);
    try {
      if (!getStoredToken()) {
        window.location.href = "/login";
        return;
      }
      const res = await voxaApi.claimDailyFlameReward();
      playVoxaSfx("coin");
      setBoostMsg(res.message);
      loadWallData(activeTab, selectedTopic);
      setTimeout(() => setBoostMsg(null), 4000);
    } catch (err: unknown) {
      setBoostMsg(
        err instanceof Error ? err.message : "Could not claim daily reward"
      );
      setTimeout(() => setBoostMsg(null), 3500);
    } finally {
      setClaimingDaily(false);
    }
  };

  const handleBoostMyProfile = async () => {
    try {
      const updated = await voxaApi.boostProfileWithCoins();
      setBoostMsg(
        `⚡ @${updated.username} Boosted to #1 on Wall! (${updated.coins_balance} 🔥 left)`
      );
      loadWallData(activeTab);
      setTimeout(() => setBoostMsg(null), 3500);
    } catch (err: unknown) {
      setBoostMsg(
        err instanceof Error
          ? err.message
          : "Log in & earn 50 🔥 Coins to boost!"
      );
      setTimeout(() => setBoostMsg(null), 3500);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      {boostMsg && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-extrabold text-[#FF5A36]">
          {boostMsg}
        </div>
      )}

      {/* Page Title Row + Spin the Wheel + Boost Profile with Flame Coins */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            {t.wall}
          </h1>
          <p className="text-xs font-semibold text-slate-400">
            {t.wallSub}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={claimingDaily}
            onClick={handleDailyClaim}
            title="Claim your daily Flame Coin streak bonus!"
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 transition"
          >
            <Gift className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>
              {claimingDaily
                ? "..."
                : lang === "ar"
                ? "مكافأة اليوم"
                : "Daily Claim (+🔥)"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSpinWheel}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF3B5C] to-[#FF7A36] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 transition"
          >
            <Dices className={`h-3.5 w-3.5 ${spinningWheel ? "animate-spin" : ""}`} />
            <span>
              {lang === "ar" ? "عجلة التحديات" : "Spin Q&A Wheel"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleBoostMyProfile}
            title="Spend 50 Flame Coins to feature your profile on the Wall"
            className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-[#FF5A36] hover:bg-orange-100 transition"
          >
            <Zap className="h-3.5 w-3.5 fill-[#FF5A36]" />
            <span>{lang === "ar" ? "ترقية (50 🔥)" : "Boost (50 🔥)"}</span>
          </button>
        </div>
      </div>

      {/* Weekly Hot Take Challenge Banner */}
      {weeklyChallenge && (
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-[#3a1220] p-5 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#FF5A36]">
              <span>🏆 {weeklyChallenge.title}</span>
              <span>• +{weeklyChallenge.reward_coins} 🔥</span>
            </div>
            <p className="text-sm sm:text-base font-black text-white leading-snug">
              &ldquo;{weeklyChallenge.prompt}&rdquo;
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTopPrompt({
                id: "weekly-challenge",
                prompt_body: weeklyChallenge.prompt,
                category: weeklyChallenge.title,
                author_name: "Que.fm Official",
                author_avatar: "",
                bg_image: "",
                answers_count: 1,
              });
              setTopAnswerText("");
              setTopPhotoUrl("");
            }}
            className="shrink-0 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white shadow-md hover:bg-[#e94d2b] transition"
          >
            {lang === "ar" ? "شارك في التحدي →" : "Answer Challenge →"}
          </button>
        </div>
      )}

      {/* First-Time Onboarding Quickstart Card */}
      {showOnboarding && (
        <div className="rounded-3xl border border-orange-200/80 bg-gradient-to-r from-orange-50 via-white to-rose-50 p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {lang === "ar" ? "✨ مرحباً بك في Que.fm!" : "✨ Welcome to Que.fm — Quick Start"}
              </h3>
              <p className="text-[11px] font-medium text-slate-500">
                {lang === "ar"
                  ? "3 خطوات سريعة لتبدأ في استقبال الأسئلة المجهولة:"
                  : "3 quick steps to start receiving anonymous questions:"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowOnboarding(false);
                window.localStorage.setItem("voxa_onboarding_dismissed", "1");
              }}
              className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Link
              href="/settings"
              className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-black text-[#FF5A36]">
                  1
                </span>
                <span className="truncate">Set Avatar &amp; Cover</span>
              </span>
              <span className="shrink-0 text-slate-400">→</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                const raw = window.localStorage.getItem("voxa_user");
                const u = raw ? (JSON.parse(raw) as { username?: string }) : null;
                const url = `${window.location.origin}/u/${u?.username || ""}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopiedMyLink(true);
                setTimeout(() => setCopiedMyLink(false), 2000);
              }}
              className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-start text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-black text-[#FF5A36]">
                  2
                </span>
                <span className="truncate">
                  {copiedMyLink ? "Link Copied ✓" : "Copy My Que.fm Link"}
                </span>
              </span>
              <span className="shrink-0 text-slate-400">🔗</span>
            </button>
            <Link
              href="/inbox"
              className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-black text-[#FF5A36]">
                  3
                </span>
                <span className="truncate">Answer 1st Question</span>
              </span>
              <span className="shrink-0 text-slate-400">→</span>
            </Link>
          </div>
        </div>
      )}

      {/* Interactive Spin the Q&A Wheel Result Card */}
      {wheelChallenge && (
        <div className="rounded-2xl border-2 border-[#FF5A36] bg-gradient-to-r from-orange-50 via-white to-rose-50 p-4 shadow-md">
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FF5A36] px-2.5 py-0.5 text-[10px] font-black text-white">
              <Sparkles className="h-3 w-3" />
              <span>{wheelChallenge.category}</span>
            </span>
            <button
              type="button"
              onClick={() => setWheelChallenge(null)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              ✕
            </button>
          </div>
          <p className="text-base font-black text-slate-900 mb-3">
            &ldquo;{wheelChallenge.prompt}&rdquo;
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTopPrompt({
                  id: "wheel",
                  prompt_body: wheelChallenge.prompt,
                  category: wheelChallenge.category,
                  author_name: "Q&A Wheel",
                  author_avatar: "",
                  bg_image: "",
                  answers_count: 1,
                });
                setTopAnswerText("");
                setTopPhotoUrl("");
                setTopVoice(null);
              }}
              className="rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#e94d2b]"
            >
              {lang === "ar"
                ? "أجب واربح +25 🔥"
                : "Answer Challenge (+25 🔥)"}
            </button>
            <button
              type="button"
              onClick={handleSpinWheel}
              className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {lang === "ar" ? "أدر العجلة مجدداً 🎲" : "Spin Again 🎲"}
            </button>
          </div>
        </div>
      )}

      {/* Image 4: "Top questions" Horizontal Story Cards with [ Answer ] Button */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            Top questions
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = !hideTopQuestions;
                setHideTopQuestions(next);
                window.localStorage.setItem("voxa_hide_top_q", next ? "1" : "0");
              }}
              className="text-xs font-bold text-slate-400 hover:text-[#FF5A36] transition"
            >
              {hideTopQuestions
                ? lang === "ar"
                  ? "إظهار"
                  : "Show"
                : lang === "ar"
                ? "إخفاء"
                : "Hide"}
            </button>
            <Link
              href="/inbox"
              className="text-xs font-bold text-slate-400 hover:text-[#FF5A36]"
            >
              Browse all
            </Link>
          </div>
        </div>

        {!hideTopQuestions && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {topQuestions.map((tq) => (
            <div
              key={tq.id}
              className="group relative flex h-48 flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-white shadow-md"
            >
              <img
                src={tq.bg_image}
                alt={tq.prompt_body}
                className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/50 to-black/85" />

              <div className="relative z-10 flex items-center gap-1.5">
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                  ★
                </span>
                <span className="truncate text-[11px] font-bold text-white/90">
                  {tq.author_name}
                </span>
              </div>

              <p className="relative z-10 text-xs sm:text-sm font-extrabold leading-snug text-white line-clamp-3">
                {tq.prompt_body}
              </p>

              <button
                type="button"
                onClick={() => {
                  setActiveTopPrompt(tq);
                  setTopAnswerText("");
                  setTopPhotoUrl("");
                  setTopVoice(null);
                }}
                className="relative z-10 w-full rounded-full border border-white/60 bg-black/40 py-1.5 text-xs font-extrabold text-white backdrop-blur-sm hover:bg-[#FF5A36] hover:border-[#FF5A36] transition"
              >
                Answer
              </button>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* Feature 4: Top Creators Streak & Flame Leaderboard Strip */}
      {creators.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-[#FF5A36] fill-[#FF5A36]" />
              <span>Top Creators This Week • Streak Leaderboard</span>
            </span>
            <button
              type="button"
              onClick={() => setLeaderboardOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FF5A36] hover:bg-orange-100 transition"
            >
              <Trophy className="h-3 w-3" />
              <span>Full Leaderboard</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {creators.slice(0, 3).map((c, index) => (
              <Link
                key={c.id}
                href={`/u/${c.username}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 hover:border-[#FF5A36] hover:bg-white transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={
                        voxaApi.resolveMediaUrl(c.avatar_url) ||
                        `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                      }
                      onError={(e) => {
                        e.currentTarget.src = `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`;
                      }}
                      alt={c.display_name}
                      className="h-10 w-10 rounded-full border border-slate-200 bg-slate-100 object-cover"
                    />
                    <span className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-[9px] font-black text-white">
                      {index + 1}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-slate-900">
                      {c.display_name.split(" ")[0]}
                    </div>
                    <div className="truncate text-[11px] font-bold text-[#FF5A36]">
                      @{c.username}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-black text-[#FF5A36]">
                    🔥 {c.streak_days || 3}d
                  </div>
                  <div className="text-[10px] font-semibold text-slate-400 mt-0.5">
                    {c.total_likes_count || 0} ❤️
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Feed Filter Switch (All | Voice | Following) + Topic/Hashtag Pills */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            {t.latestAnswers}
          </h2>

          <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("discover")}
              className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                activeTab === "discover"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.all}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("voice")}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition ${
                activeTab === "voice"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{t.voice}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("following")}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition ${
                activeTab === "following"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>{t.following}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("saved")}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-bold transition ${
                activeTab === "saved"
                  ? "bg-[#FF5A36] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{lang === "ar" ? "المحفوظات" : "Saved"}</span>
            </button>
          </div>
        </div>

        {/* Clickable Hashtag / Topic Filter Bar + Instant Wall Keyword Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: "all", label: "✨ All Topics" },
                { id: "general", label: "#general" },
                { id: "hot_takes", label: "🔥 #hot_takes" },
                { id: "late_night", label: "🌙 #late_night" },
                { id: "tech_career", label: "🚀 #tech_career" },
              ] as const
            ).map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedTopic(topic.id)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold whitespace-nowrap transition ${
                  selectedTopic === topic.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                }`}
              >
                <Hash className="h-3 w-3 opacity-70" />
                <span>{topic.label.replace(/^#/, "")}</span>
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={wallSearchQuery}
              onChange={(e) => setWallSearchQuery(e.target.value)}
              placeholder={
                lang === "ar"
                  ? "ابحث في الأسئلة والإجابات..."
                  : "Search questions & answers..."
              }
              className="w-full rounded-full border border-slate-200 bg-white pl-8 pr-7 py-1 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
            />
            {wallSearchQuery && (
              <button
                type="button"
                onClick={() => setWallSearchQuery("")}
                className="absolute right-2.5 top-1.5 text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Wall Feed */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-full bg-slate-200/80 animate-pulse" />
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-32 rounded-full bg-slate-200/80 animate-pulse" />
                  <div className="h-2.5 w-20 rounded-full bg-slate-100 animate-pulse" />
                </div>
              </div>
              <div className="space-y-2.5 mb-4">
                <div className="h-3.5 w-3/4 rounded-full bg-slate-200/80 animate-pulse" />
                <div className="h-3 w-full rounded-full bg-slate-100 animate-pulse" />
                <div className="h-3 w-5/6 rounded-full bg-slate-100 animate-pulse" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="h-5 w-28 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-5 w-16 rounded-full bg-slate-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : feed.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-2xl">
            ✨
          </div>
          <h3 className="text-base font-black text-slate-900">
            {lang === "ar" ? "لا توجد إجابات هنا بعد" : "No Q&A cards here yet"}
          </h3>
          <p className="mx-auto mt-1 max-w-xs text-xs font-medium text-slate-500">
            {wallSearchQuery || selectedTopic !== "all"
              ? lang === "ar"
                ? "جرّب مسح البحث أو اختيار موضوع آخر."
                : "Try clearing your search or switching to another topic."
              : lang === "ar"
              ? "تابع صناع المحتوى أو شارك رابطك لتبدأ التفاعل!"
              : "Follow creators or share your Voxa link to get the conversation started!"}
          </p>
          {(wallSearchQuery || selectedTopic !== "all" || activeTab !== "discover") && (
            <button
              type="button"
              onClick={() => {
                setWallSearchQuery("");
                setSelectedTopic("all");
                setActiveTab("discover");
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#e94d2b] transition"
            >
              {lang === "ar" ? "عرض كل الإجابات" : "Show All Answers"}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {feed.map((item) => (
            <QACard
              key={item.answer_id}
              item={item}
              onOpenStoryModal={(card) => setStoryCardItem(card)}
              onTopicSelect={(tag) => setSelectedTopic(tag)}
            />
          ))}
        </div>
      )}

      {activeTopPrompt && (
        <div
          onClick={() => setActiveTopPrompt(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-extrabold text-[#FF5A36]">
                Answer Top Question (+25 🔥)
              </span>
              <button
                type="button"
                onClick={() => setActiveTopPrompt(null)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="text-lg font-extrabold text-slate-900 mb-4">
              {activeTopPrompt.prompt_body}
            </h3>

            <form
              onSubmit={handlePublishTopQuestionAnswer}
              className="space-y-3"
            >
              <textarea
                rows={3}
                autoFocus
                value={topAnswerText}
                onChange={(e) => setTopAnswerText(e.target.value)}
                placeholder="Write your answer..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />

              {showPhotoInput && (
                <input
                  type="url"
                  value={topPhotoUrl}
                  onChange={(e) => setTopPhotoUrl(e.target.value)}
                  placeholder="Paste an image URL..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-[#FF5A36] focus:outline-none"
                />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPhotoInput(!showPhotoInput);
                    if (!topPhotoUrl) {
                      setTopPhotoUrl(
                        "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80"
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{topPhotoUrl ? "Photo Attached" : "Add Photo"}</span>
                </button>
              </div>

              <VoiceRecorderStudio
                onVoiceReady={(payload) => setTopVoice(payload)}
              />

              <button
                type="submit"
                disabled={postingTop}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
              >
                <Send className="h-4 w-4" />
                <span>
                  {postingTop ? "Posting to Wall..." : "Post Answer to Wall"}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      <StoryCardModal
        card={storyCardItem}
        onClose={() => setStoryCardItem(null)}
      />

      {/* Full Explore & Streak Leaderboard Modal */}
      {leaderboardOpen && (
        <div
          onClick={() => setLeaderboardOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#FF5A36]" />
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    🏆 Que.fm Creator Leaderboard
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-400">
                    Ranked by VIP Boost, Daily Streak & Flame Coins
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLeaderboardOpen(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {creators.map((c, idx) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 hover:border-[#FF5A36] hover:bg-white transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-black text-white">
                      {idx + 1}
                    </span>
                    <img
                      src={
                        voxaApi.resolveMediaUrl(c.avatar_url) ||
                        `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                      }
                      alt={c.display_name}
                      className="h-11 w-11 rounded-full border border-slate-200 object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-extrabold text-slate-900">
                          {c.display_name}
                        </span>
                        {c.is_boosted && (
                          <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[9px] font-black text-[#FF5A36]">
                            ⚡ VIP
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-[#FF5A36]">
                        @{c.username} • 🔥 {c.streak_days || 3}d •{" "}
                        {c.coins_balance || 150} Coins
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/u/${c.username}`}
                    onClick={() => setLeaderboardOpen(false)}
                    className="shrink-0 rounded-full bg-[#FF5A36] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-2xs hover:bg-[#e94d2b]"
                  >
                    Ask →
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
