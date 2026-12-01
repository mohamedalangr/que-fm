"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  QACardItem,
  TopQuestionCard,
  UserPublicProfile,
} from "@voxa/shared";
import {
  ArrowUp,
  BarChart2,
  Bookmark,
  Check,
  Clock,
  Dices,
  Flame,
  Gift,
  Hash,
  Image as ImageIcon,
  Link2,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  Radio,
  Search,
  Send,
  SkipForward,
  Sparkles,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { AUTH_USER_KEY, getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { QACard } from "@/components/QACard";
import { VerifiedBadge } from "@/components/QueBadges";
import { StoryCardModal } from "@/components/StoryCardModal";
import { VoiceRecorderStudio } from "@/components/VoiceRecorderStudio";

const WHEEL_CHALLENGES = [
  {
    category: "Spicy Truth",
    prompt: "What is the biggest lie you ever told to get out of plans?",
  },
  {
    category: "15s Voice Dare",
    prompt: "Record a 15-second voice note doing your best movie trailer voice!",
  },
  {
    category: "Unpopular Opinion",
    prompt: "What is something everyone pretends to like, but secretly hates?",
  },
  {
    category: "Late Night Confession",
    prompt: "What is a memory from this year you wish you could replay?",
  },
  {
    category: "Versus Challenge",
    prompt: "Know the future 10 years ahead vs Change one decision from the past?",
  },
];

function computeEngagementScore(item: QACardItem): number {
  const reactionsTotal = item.reactions
    ? Object.values(item.reactions).reduce((acc, v) => acc + (v || 0), 0)
    : item.likes_count || 0;
  const pollTotal = (item.poll_votes_a || 0) + (item.poll_votes_b || 0);
  const commentsTotal = (item.comments?.length || 0) * 2;
  const voiceBonus = item.audio_url ? 2 : 0;
  return (
    Math.max(item.likes_count || 0, reactionsTotal) * 2 +
    pollTotal +
    commentsTotal +
    voiceBonus
  );
}

export function WallView() {
  const { lang, t } = useVoxaLang();
  const [creators, setCreators] = useState<UserPublicProfile[]>([]);
  const [topQuestions, setTopQuestions] = useState<TopQuestionCard[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [activeTab, setActiveTab] = useState<
    "discover" | "voice" | "following" | "saved"
  >("discover");
  const [sortMode, setSortMode] = useState<"latest" | "trending">("latest");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [wallSearchQuery, setWallSearchQuery] = useState<string>("");
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [followBusyUsername, setFollowBusyUsername] = useState<string | null>(
    null
  );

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

  // Live "New Posts Available" background poller state
  const [pendingFeedItems, setPendingFeedItems] = useState<QACardItem[] | null>(
    null
  );
  const [newPostsCount, setNewPostsCount] = useState(0);

  // Spin the Q&A Wheel State
  const [spinningWheel, setSpinningWheel] = useState(false);
  const [wheelChallenge, setWheelChallenge] = useState<{
    category: string;
    prompt: string;
  } | null>(null);
  const [boostMsg, setBoostMsg] = useState<string | null>(null);

  // Modal Top Prompt Composer State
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

  // Upgraded Wall Quick Post & 2-Option Poll Composer (with 15s Voice + Photo Upload)
  const [composerMode, setComposerMode] = useState<"take" | "poll">("take");
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [composerPrompt, setComposerPrompt] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [pollTitle, setPollTitle] = useState("");
  const [pollOptA, setPollOptA] = useState("");
  const [pollOptB, setPollOptB] = useState("");
  const [composerShowVoice, setComposerShowVoice] = useState(false);
  const [composerVoice, setComposerVoice] = useState<{
    audioBase64: string;
    durationSec: number;
    peaks: number[];
    fileExt: string;
  } | null>(null);
  const [composerPhotoUrl, setComposerPhotoUrl] = useState("");
  const [uploadingComposerPhoto, setUploadingComposerPhoto] = useState(false);
  const composerFileRef = useRef<HTMLInputElement | null>(null);
  const [publishingComposer, setPublishingComposer] = useState(false);

  // Continuous Voice Radio Stream State
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const [radioActive, setRadioActive] = useState(false);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioIndex, setRadioIndex] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(AUTH_USER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { username?: string };
        setCurrentUsername(parsed.username || null);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleComposerPhotoSelect = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!getStoredToken()) {
      window.location.href = "/login";
      return;
    }
    setUploadingComposerPhoto(true);
    setComposerExpanded(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result || "");
        const ext = file.name.split(".").pop() || "png";
        const res = await voxaApi.uploadImageBase64(base64, ext);
        setComposerPhotoUrl(res.image_url);
      } catch {
        setBoostMsg("Could not upload photo right now");
        setTimeout(() => setBoostMsg(null), 3000);
      } finally {
        setUploadingComposerPhoto(false);
        if (composerFileRef.current) composerFileRef.current.value = "";
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishQuickComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!getStoredToken()) {
      window.location.href = "/login";
      return;
    }

    const hasMedia = Boolean(composerVoice || composerPhotoUrl.trim());
    if (composerMode === "take") {
      if (!composerBody.trim() && !hasMedia) return;
    } else {
      if (!pollOptA.trim() || !pollOptB.trim()) return;
    }

    setPublishingComposer(true);
    try {
      let uploadedAudioUrl: string | null = null;
      let uploadedAudioDur: number | null = null;

      if (composerVoice) {
        const up = await voxaApi.uploadAudioBase64(
          composerVoice.audioBase64,
          composerVoice.fileExt,
          composerVoice.durationSec
        );
        uploadedAudioUrl = up.audio_url;
        uploadedAudioDur = up.duration_sec;
      }

      const cleanA = pollOptA.trim().replace(/\s+vs\.?\s+/gi, " / ");
      const cleanB = pollOptB.trim().replace(/\s+vs\.?\s+/gi, " / ");
      const promptBody =
        composerMode === "take"
          ? composerPrompt.trim() ||
            (uploadedAudioUrl
              ? lang === "ar"
                ? "ملاحظة صوتية"
                : "Voice Note"
              : lang === "ar"
              ? "خاطرة سريعة"
              : "Hot Take")
          : `${pollTitle.trim() ? `${pollTitle.trim()}: ` : ""}${cleanA} vs ${cleanB}`;

      const textBody =
        composerMode === "take"
          ? composerBody.trim() || null
          : composerBody.trim() ||
            (lang === "ar"
              ? `صوّت الآن: ${cleanA} أم ${cleanB}؟`
              : `Vote below: ${cleanA} or ${cleanB}?`);

      const created = await voxaApi.answerDirectPrompt({
        prompt_body: promptBody,
        prompt_tag: composerMode === "take" ? "hot_takes" : "general",
        text_body: textBody,
        photo_url: composerPhotoUrl.trim() || null,
        audio_url: uploadedAudioUrl,
        audio_duration_sec: uploadedAudioDur,
        waveform_peaks: composerVoice?.peaks,
      });

      playVoxaSfx("success");
      setFeed((prev) => [created, ...prev]);
      setComposerPrompt("");
      setComposerBody("");
      setPollTitle("");
      setPollOptA("");
      setPollOptB("");
      setComposerPhotoUrl("");
      setComposerVoice(null);
      setComposerShowVoice(false);
      setComposerExpanded(false);
    } catch (err: unknown) {
      setBoostMsg(
        err instanceof Error ? err.message : "Could not publish post right now"
      );
      setTimeout(() => setBoostMsg(null), 3500);
    } finally {
      setPublishingComposer(false);
    }
  };

  const loadWallData = async (
    tab: "discover" | "voice" | "following" | "saved",
    topic = selectedTopic,
    query = wallSearchQuery
  ) => {
    setLoading(true);
    setPendingFeedItems(null);
    setNewPostsCount(0);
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

  // Upgrade 3: Lightweight background check every 30s for new Wall posts
  useEffect(() => {
    if (loading || activeTab === "saved" || wallSearchQuery.trim()) return;

    const interval = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const fresh = await voxaApi.getFeed(
          activeTab,
          selectedTopic !== "all" ? selectedTopic : undefined,
          undefined
        );
        if (!fresh || fresh.length === 0) return;
        const currentIds = new Set(feed.map((f) => f.answer_id));
        const unseen = fresh.filter((item) => !currentIds.has(item.answer_id));
        if (unseen.length > 0) {
          setPendingFeedItems(fresh);
          setNewPostsCount(unseen.length);
        }
      } catch {
        // ignore background poll failures
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [loading, activeTab, selectedTopic, wallSearchQuery, feed]);

  const handleApplyNewPosts = () => {
    if (pendingFeedItems) {
      setFeed(pendingFeedItems);
    }
    setPendingFeedItems(null);
    setNewPostsCount(0);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Upgrade 4: Inline 1-tap Follow / Unfollow handler for sidebar & empty state
  const handleToggleFollowCreator = async (
    e: React.MouseEvent,
    creator: UserPublicProfile
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!getStoredToken()) {
      window.location.href = "/login";
      return;
    }
    setFollowBusyUsername(creator.username);
    try {
      const res = await voxaApi.toggleFollow(creator.username);
      setCreators((prev) =>
        prev.map((c) =>
          c.username === creator.username
            ? {
                ...c,
                is_followed_by_me: res.following,
                followers_count: Math.max(
                  0,
                  (c.followers_count || 0) + (res.following ? 1 : -1)
                ),
              }
            : c
        )
      );
      if (activeTab === "following" && res.following) {
        loadWallData("following", selectedTopic, wallSearchQuery);
      }
    } catch {
      // ignore
    } finally {
      setFollowBusyUsername(null);
    }
  };

  // Sorted Feed (Latest vs Trending)
  const displayedFeed = useMemo(() => {
    if (sortMode === "latest") return feed;
    return [...feed].sort(
      (a, b) => computeEngagementScore(b) - computeEngagementScore(a)
    );
  }, [feed, sortMode]);

  // Upgrade 5: Continuous Voice Radio Stream playlist (non-secret voice items)
  const voicePlaylist = useMemo(
    () =>
      displayedFeed.filter((item) => Boolean(item.audio_url) && !item.is_secret),
    [displayedFeed]
  );

  const activeRadioItem =
    radioActive && voicePlaylist.length > 0
      ? voicePlaylist[Math.min(radioIndex, voicePlaylist.length - 1)]
      : null;

  useEffect(() => {
    if (!radioActive) return;
    if (!activeRadioItem) {
      setRadioActive(false);
      setRadioPlaying(false);
      return;
    }
    const audio = radioAudioRef.current;
    if (!audio) return;
    const resolved = voxaApi.resolveMediaUrl(activeRadioItem.audio_url) || "";
    if (!resolved) return;
    audio.src = resolved;
    audio
      .play()
      .then(() => {
        setRadioPlaying(true);
        const cardEl = document.getElementById(
          `wall-card-${activeRadioItem.answer_id}`
        );
        cardEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      })
      .catch(() => setRadioPlaying(false));
  }, [radioActive, radioIndex, activeRadioItem?.answer_id]);

  const handleStartOrToggleRadio = () => {
    if (voicePlaylist.length === 0) return;
    if (!radioActive) {
      setRadioIndex(0);
      setRadioActive(true);
      return;
    }
    const audio = radioAudioRef.current;
    if (!audio) return;
    if (radioPlaying) {
      audio.pause();
      setRadioPlaying(false);
    } else {
      audio
        .play()
        .then(() => setRadioPlaying(true))
        .catch(() => setRadioPlaying(false));
    }
  };

  const handleNextRadioTrack = () => {
    if (voicePlaylist.length === 0) return;
    if (radioIndex + 1 < voicePlaylist.length) {
      setRadioIndex((i) => i + 1);
    } else {
      setRadioActive(false);
      setRadioPlaying(false);
      setRadioIndex(0);
    }
  };

  const handleStopRadio = () => {
    const audio = radioAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setRadioActive(false);
    setRadioPlaying(false);
  };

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
        `@${updated.username} boosted to #1 on the Wall (${updated.coins_balance} Flame Coins remaining)`
      );
      loadWallData(activeTab);
      setTimeout(() => setBoostMsg(null), 3500);
    } catch (err: unknown) {
      setBoostMsg(
        err instanceof Error
          ? err.message
          : "Sign in and earn 50 Flame Coins to boost your profile"
      );
      setTimeout(() => setBoostMsg(null), 3500);
    }
  };

  const suggestedCreators = useMemo(
    () =>
      creators
        .filter((c) => !currentUsername || c.username !== currentUsername)
        .slice(0, 5),
    [creators, currentUsername]
  );

  return (
    <div className="w-full space-y-5">
      {/* Hidden audio element for Continuous Voice Radio Stream */}
      <audio
        ref={radioAudioRef}
        onEnded={handleNextRadioTrack}
        className="hidden"
      />

      {/* Hidden file input for Composer Photo Upload */}
      <input
        ref={composerFileRef}
        type="file"
        accept="image/*"
        onChange={handleComposerPhotoSelect}
        className="hidden"
      />

      {boostMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-bold text-[#FF5A36]">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{boostMsg}</span>
        </div>
      )}

      {/* Compact Editorial Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {t.wall}
          </h1>
          <p className="text-xs font-medium text-slate-500">{t.wallSub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {voicePlaylist.length > 0 && (
            <button
              type="button"
              onClick={handleStartOrToggleRadio}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                radioActive
                  ? "bg-[#FF5A36] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36]"
              }`}
            >
              <Radio
                className={`h-3.5 w-3.5 ${
                  radioActive && radioPlaying ? "animate-pulse" : "text-[#FF5A36]"
                } ${radioActive ? "text-white" : ""}`}
              />
              <span>
                {radioActive
                  ? radioPlaying
                    ? lang === "ar"
                      ? "إيقاف مؤقت للبث"
                      : "Pause Voice Stream"
                    : lang === "ar"
                    ? "استئناف البث"
                    : "Resume Stream"
                  : lang === "ar"
                  ? `تشغيل الصوتيات (${voicePlaylist.length})`
                  : `Play Voice Stream (${voicePlaylist.length})`}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={claimingDaily}
            onClick={handleDailyClaim}
            title="Claim your daily Flame Coin streak bonus!"
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
          >
            <Gift className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>
              {claimingDaily
                ? "..."
                : lang === "ar"
                ? "مكافأة اليوم"
                : "Daily Claim"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSpinWheel}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition"
          >
            <Dices
              className={`h-3.5 w-3.5 text-[#FF5A36] ${
                spinningWheel ? "animate-spin" : ""
              }`}
            />
            <span>{lang === "ar" ? "عجلة الأسئلة" : "Random Prompt"}</span>
          </button>

          <button
            type="button"
            onClick={handleBoostMyProfile}
            title="Spend 50 Flame Coins to feature your profile on the Wall"
            className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-[#FF5A36] hover:bg-orange-100 transition"
          >
            <Zap className="h-3.5 w-3.5 fill-[#FF5A36]" />
            <span>{lang === "ar" ? "ترقية (50)" : "Boost · 50"}</span>
          </button>
        </div>
      </div>

      {/* Upgrade 1: Editorial 2-Column Desktop Layout (Main Feed + Sticky Right Rail) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-start">
        {/* LEFT / MAIN FEED COLUMN */}
        <div className="min-w-0 space-y-5">
          {/* Active Voice Radio Mini-Player Bar */}
          {radioActive && activeRadioItem && (
            <div className="sticky top-16 z-30 flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-white shadow-lg">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={handleStartOrToggleRadio}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF5A36] text-white hover:bg-[#e94d2b] transition"
                >
                  {radioPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 ml-0.5 fill-current" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF5A36]">
                    <Radio className="h-3 w-3 animate-pulse" />
                    <span>
                      Voice Stream · {radioIndex + 1}/{voicePlaylist.length}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="truncate text-white">
                      @{activeRadioItem.author.username}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-300">
                    {activeRadioItem.question_body}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleNextRadioTrack}
                  title="Next voice note"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition"
                >
                  <span>{lang === "ar" ? "التالي" : "Next"}</span>
                  <SkipForward className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={handleStopRadio}
                  title="Close Voice Stream"
                  className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white transition"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Upgrade 2: Threads-Style Quick Post & Poll Composer + 15s Voice & Photo Upload */}
          <form
            onSubmit={handlePublishQuickComposer}
            className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition focus-within:border-slate-300"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setComposerMode("take");
                    setComposerExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    composerMode === "take"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>
                    {lang === "ar" ? "خاطرة أو رأي" : "Post a Hot Take"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComposerMode("poll");
                    setComposerExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    composerMode === "poll"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>
                    {lang === "ar" ? "تصويت مقارن" : "2-Option Poll"}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setComposerExpanded(true);
                    setComposerShowVoice((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    composerShowVoice || composerVoice
                      ? "border-[#FF5A36] bg-orange-50 text-[#FF5A36]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <Mic className="h-3 w-3 text-[#FF5A36]" />
                  <span>
                    {composerVoice
                      ? lang === "ar"
                        ? "تم التسجيل"
                        : `Voice (${composerVoice.durationSec}s)`
                      : lang === "ar"
                      ? "صوت 15ث"
                      : "15s Voice"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={uploadingComposerPhoto}
                  onClick={() => composerFileRef.current?.click()}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    composerPhotoUrl
                      ? "border-[#FF5A36] bg-orange-50 text-[#FF5A36]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <ImageIcon className="h-3 w-3 text-[#FF5A36]" />
                  <span>
                    {uploadingComposerPhoto
                      ? "..."
                      : composerPhotoUrl
                      ? lang === "ar"
                        ? "صورة مرفقة"
                        : "Photo Added"
                      : lang === "ar"
                      ? "صورة"
                      : "Photo"}
                  </span>
                </button>
              </div>
            </div>

            {composerMode === "take" ? (
              <div className="space-y-2.5">
                {composerExpanded && (
                  <input
                    type="text"
                    dir="auto"
                    maxLength={120}
                    value={composerPrompt}
                    onChange={(e) => setComposerPrompt(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "عنوان أو سؤال قصير (اختياري — مثال: رأي غير شائع)"
                        : "Optional prompt headline (e.g. Unpopular opinion on remote work)"
                    }
                    className="w-full rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                )}
                <textarea
                  rows={composerExpanded ? 3 : 2}
                  dir="auto"
                  maxLength={500}
                  value={composerBody}
                  onFocus={() => setComposerExpanded(true)}
                  onChange={(e) => setComposerBody(e.target.value)}
                  placeholder={
                    lang === "ar"
                      ? "شارك رأيك الصريح، ملاحظة صوتية، أو سؤالاً مفتوحاً مع الحائط..."
                      : "Share a thought, 15s voice note, or open question with the Wall..."
                  }
                  className="w-full resize-none rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  dir="auto"
                  maxLength={100}
                  value={pollTitle}
                  onChange={(e) => setPollTitle(e.target.value)}
                  placeholder={
                    lang === "ar"
                      ? "سؤال التصويت (اختياري — مثال: أيهما تفضّل؟)"
                      : "Poll question (optional — e.g. Which wins for deep focus?)"
                  }
                  className="w-full rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    dir="auto"
                    required
                    maxLength={42}
                    value={pollOptA}
                    onChange={(e) => setPollOptA(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "الخيار الأول (A)"
                        : "Option A (e.g. Late night)"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="auto"
                    required
                    maxLength={42}
                    value={pollOptB}
                    onChange={(e) => setPollOptB(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "الخيار الثاني (B)"
                        : "Option B (e.g. Early morning)"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  dir="auto"
                  maxLength={280}
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  placeholder={
                    lang === "ar"
                      ? "رأيك الشخصي أو تعليقك على التصويت (اختياري)..."
                      : "Add your own pick or commentary (optional)..."
                  }
                  className="w-full rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {/* Attached Photo Preview */}
            {composerPhotoUrl && (
              <div className="mt-2.5 relative inline-block overflow-hidden rounded-xl border border-slate-200">
                <img
                  src={
                    voxaApi.resolveMediaUrl(composerPhotoUrl) ||
                    composerPhotoUrl
                  }
                  alt="Upload preview"
                  className="h-28 w-auto object-cover"
                />
                <button
                  type="button"
                  onClick={() => setComposerPhotoUrl("")}
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white hover:bg-black"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {/* Inline 15s Voice Recorder */}
            {composerShowVoice && (
              <div className="mt-2.5">
                <VoiceRecorderStudio
                  onVoiceReady={(payload) => setComposerVoice(payload)}
                />
              </div>
            )}

            {(composerExpanded ||
              composerMode === "poll" ||
              composerBody.trim() ||
              Boolean(composerVoice) ||
              Boolean(composerPhotoUrl)) && (
              <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setComposerExpanded(false);
                    setComposerPrompt("");
                    setComposerBody("");
                    setPollTitle("");
                    setPollOptA("");
                    setPollOptB("");
                    setComposerPhotoUrl("");
                    setComposerVoice(null);
                    setComposerShowVoice(false);
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 transition"
                >
                  {lang === "ar" ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={
                    publishingComposer ||
                    uploadingComposerPhoto ||
                    (composerMode === "take"
                      ? !composerBody.trim() &&
                        !composerVoice &&
                        !composerPhotoUrl.trim()
                      : !pollOptA.trim() || !pollOptB.trim())
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#e94d2b] disabled:opacity-45 transition"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {publishingComposer
                      ? lang === "ar"
                        ? "جارٍ النشر..."
                        : "Publishing..."
                      : composerMode === "poll"
                      ? lang === "ar"
                        ? "نشر التصويت"
                        : "Publish Poll"
                      : lang === "ar"
                      ? "نشر على الحائط"
                      : "Post to Wall"}
                  </span>
                </button>
              </div>
            )}
          </form>

          {/* Interactive Spin the Q&A Wheel Result Card */}
          {wheelChallenge && (
            <div className="rounded-2xl border border-[#FF5A36]/50 bg-orange-50/40 p-4 shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF5A36] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <Sparkles className="h-3 w-3" />
                  <span>{wheelChallenge.category}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setWheelChallenge(null)}
                  className="rounded-full p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-base font-bold text-slate-900 mb-3">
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#e94d2b]"
                >
                  <span>
                    {lang === "ar"
                      ? "أجب واربح +25"
                      : "Answer Prompt · +25"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleSpinWheel}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Dices className="h-3.5 w-3.5 text-slate-500" />
                  <span>{lang === "ar" ? "سؤال آخر" : "Spin Again"}</span>
                </button>
              </div>
            </div>
          )}

          {/* First-Time Onboarding Quickstart Card */}
          {showOnboarding && (
            <div className="rounded-2xl border border-orange-200/80 bg-gradient-to-r from-orange-50/70 via-white to-rose-50/70 p-4 shadow-2xs">
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <div>
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Sparkles className="h-4 w-4 text-[#FF5A36]" />
                    <span>
                      {lang === "ar"
                        ? "مرحباً بك في Que.fm"
                        : "Welcome to Que.fm — Quick Start"}
                    </span>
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
                    window.localStorage.setItem(
                      "voxa_onboarding_dismissed",
                      "1"
                    );
                  }}
                  className="rounded-full bg-white/80 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Link
                  href="/settings"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-bold text-[#FF5A36]">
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
                    const u = raw
                      ? (JSON.parse(raw) as { username?: string })
                      : null;
                    const url = `${window.location.origin}/@${
                      u?.username || ""
                    }`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setCopiedMyLink(true);
                    setTimeout(() => setCopiedMyLink(false), 2000);
                  }}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-start text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-bold text-[#FF5A36]">
                      2
                    </span>
                    <span className="truncate">
                      {copiedMyLink ? "Link Copied" : "Copy My @Link"}
                    </span>
                  </span>
                  {copiedMyLink ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </button>
                <Link
                  href="/inbox"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-bold text-[#FF5A36]">
                      3
                    </span>
                    <span className="truncate">Answer 1st Question</span>
                  </span>
                  <span className="shrink-0 text-slate-400">→</span>
                </Link>
              </div>
            </div>
          )}

          {/* Top Questions Horizontal Cards */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {lang === "ar" ? "أبرز الأسئلة" : "Featured Prompts"}
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !hideTopQuestions;
                    setHideTopQuestions(next);
                    window.localStorage.setItem(
                      "voxa_hide_top_q",
                      next ? "1" : "0"
                    );
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-[#FF5A36] transition"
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
                  className="text-xs font-semibold text-slate-400 hover:text-[#FF5A36]"
                >
                  {lang === "ar" ? "صندوق الوارد" : "Open Inbox"}
                </Link>
              </div>
            </div>

            {!hideTopQuestions && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {topQuestions.map((tq) => (
                  <div
                    key={tq.id}
                    className="group relative flex h-44 flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-white shadow-sm"
                  >
                    <img
                      src={tq.bg_image}
                      alt={tq.prompt_body}
                      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/50 to-black/85" />

                    <div className="relative z-10 flex items-center gap-1.5">
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-slate-950">
                        ★
                      </span>
                      <span className="truncate text-[11px] font-semibold text-white/90">
                        {tq.author_name}
                      </span>
                    </div>

                    <p className="relative z-10 text-xs sm:text-sm font-bold leading-snug text-white line-clamp-3">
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
                      className="relative z-10 w-full rounded-full border border-white/60 bg-black/40 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-[#FF5A36] hover:border-[#FF5A36] transition"
                    >
                      {lang === "ar" ? "أجب" : "Answer"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upgrade 3: Feed Tabs + Latest/Trending Sort Switch + Search */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Feed Filter Switch */}
              <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setActiveTab("discover")}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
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
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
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
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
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
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    activeTab === "saved"
                      ? "bg-[#FF5A36] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>{lang === "ar" ? "المحفوظات" : "Saved"}</span>
                </button>
              </div>

              {/* Latest vs Trending Sort Switch */}
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setSortMode("latest")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    sortMode === "latest"
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>{lang === "ar" ? "الأحدث" : "Latest"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode("trending")}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    sortMode === "trending"
                      ? "bg-slate-900 text-white"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <TrendingUp className="h-3 w-3 text-[#FF5A36]" />
                  <span>{lang === "ar" ? "الأكثر تفاعلاً" : "Trending"}</span>
                </button>
              </div>
            </div>

            {/* Topic Pills + Instant Wall Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: "all", label: "All Topics" },
                    { id: "general", label: "general" },
                    { id: "hot_takes", label: "hot_takes" },
                    { id: "late_night", label: "late_night" },
                    { id: "tech_career", label: "tech_career" },
                  ] as const
                ).map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopic(topic.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                      selectedTopic === topic.id
                        ? "bg-slate-900 text-white shadow-2xs"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                    }`}
                  >
                    {topic.id === "all" ? (
                      <Sparkles className="h-3 w-3 opacity-75" />
                    ) : (
                      <Hash className="h-3 w-3 opacity-70" />
                    )}
                    <span>{topic.label}</span>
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
                    className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live "Show X new posts" Floating Banner */}
          {newPostsCount > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleApplyNewPosts}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:bg-[#FF5A36] transition"
              >
                <ArrowUp className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>
                  {lang === "ar"
                    ? `عرض ${newPostsCount} منشورات جديدة`
                    : `Show ${newPostsCount} new ${
                        newPostsCount === 1 ? "post" : "posts"
                      }`}
                </span>
              </button>
            </div>
          )}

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
          ) : displayedFeed.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs space-y-4">
              <div>
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {activeTab === "following"
                    ? lang === "ar"
                      ? "حائط المتابعين فارغ حالياً"
                      : "Your Following feed is empty"
                    : lang === "ar"
                    ? "لا توجد إجابات هنا بعد"
                    : "No Q&A cards here yet"}
                </h3>
                <p className="mx-auto mt-1 max-w-xs text-xs font-medium text-slate-500">
                  {activeTab === "following"
                    ? lang === "ar"
                      ? "تابع بعض صناع المحتوى أدناه لتظهر إجاباتهم الصوتية والنصية هنا مباشرة."
                      : "Follow creators below in one tap to populate your personal feed."
                    : wallSearchQuery || selectedTopic !== "all"
                    ? lang === "ar"
                      ? "جرّب مسح البحث أو اختيار موضوع آخر."
                      : "Try clearing your search or switching to another topic."
                    : lang === "ar"
                    ? "تابع صناع المحتوى أو شارك رابطك لتبدأ التفاعل!"
                    : "Follow creators or share your Que.fm link to get the conversation started!"}
                </p>
              </div>

              {/* Upgrade 4: Inline 1-tap Follow Suggestions inside empty Following tab */}
              {activeTab === "following" && suggestedCreators.length > 0 && (
                <div className="mx-auto max-w-md space-y-2 text-start pt-2">
                  {suggestedCreators.slice(0, 4).map((c) => {
                    const isFollowing = Boolean(c.is_followed_by_me);
                    return (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5"
                      >
                        <Link
                          href={`/u/${c.username}`}
                          className="flex items-center gap-2.5 min-w-0"
                        >
                          <img
                            src={
                              voxaApi.resolveMediaUrl(c.avatar_url) ||
                              `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                            }
                            alt={c.display_name}
                            className="h-9 w-9 rounded-full border border-slate-200 object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                              <span className="truncate">{c.display_name}</span>
                              {c.is_verified && <VerifiedBadge size="sm" />}
                            </div>
                            <div className="truncate text-[11px] font-medium text-slate-500">
                              @{c.username} · {c.answered_count || 0} answers
                            </div>
                          </div>
                        </Link>
                        <button
                          type="button"
                          disabled={followBusyUsername === c.username}
                          onClick={(e) => handleToggleFollowCreator(e, c)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition shrink-0 ${
                            isFollowing
                              ? "border border-slate-200 bg-white text-slate-700"
                              : "bg-[#FF5A36] text-white hover:bg-[#e94d2b]"
                          }`}
                        >
                          {isFollowing ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              <span>
                                {lang === "ar" ? "متابَع" : "Following"}
                              </span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" />
                              <span>{lang === "ar" ? "متابعة" : "Follow"}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {(wallSearchQuery ||
                selectedTopic !== "all" ||
                activeTab !== "discover") && (
                <button
                  type="button"
                  onClick={() => {
                    setWallSearchQuery("");
                    setSelectedTopic("all");
                    setActiveTab("discover");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition"
                >
                  {lang === "ar" ? "عرض كل الإجابات" : "Explore All Answers"}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {displayedFeed.map((item) => {
                const isRadioCurrent =
                  radioActive && activeRadioItem?.answer_id === item.answer_id;
                return (
                  <div
                    key={item.answer_id}
                    id={`wall-card-${item.answer_id}`}
                    className={`rounded-2xl transition ${
                      isRadioCurrent
                        ? "ring-2 ring-[#FF5A36] ring-offset-2"
                        : ""
                    }`}
                  >
                    <QACard
                      item={item}
                      onOpenStoryModal={(card) => setStoryCardItem(card)}
                      onTopicSelect={(tag) => setSelectedTopic(tag)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT / STICKY SIDEBAR RAIL */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          {/* Weekly Hot Take Challenge Card */}
          {weeklyChallenge && (
            <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-[#3a1220] p-4 text-white shadow-md space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF5A36]">
                <Trophy className="h-3 w-3" />
                <span>{weeklyChallenge.title}</span>
                <span>· +{weeklyChallenge.reward_coins}</span>
              </div>
              <p className="text-sm font-bold text-white leading-snug">
                &ldquo;{weeklyChallenge.prompt}&rdquo;
              </p>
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
                className="w-full rounded-full bg-[#FF5A36] py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#e94d2b] transition"
              >
                {lang === "ar" ? "شارك في التحدي →" : "Answer Challenge →"}
              </button>
            </div>
          )}

          {/* Upgrade 4: Suggested & Top Creators with 1-Tap Follow + Ask */}
          {creators.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-[#FF5A36] fill-[#FF5A36]" />
                  <span>
                    {lang === "ar" ? "صناع المحتوى" : "Creators to Follow"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-[#FF5A36] hover:bg-orange-100 transition"
                >
                  <Trophy className="h-3 w-3" />
                  <span>{lang === "ar" ? "الترتيب" : "Leaderboard"}</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {creators.slice(0, 5).map((c, index) => {
                  const isMe =
                    Boolean(currentUsername) && c.username === currentUsername;
                  const isFollowing = Boolean(c.is_followed_by_me);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 hover:border-slate-200 hover:bg-white transition"
                    >
                      <Link
                        href={`/u/${c.username}`}
                        className="flex items-center gap-2.5 min-w-0"
                      >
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
                            className="h-9 w-9 rounded-full border border-slate-200 bg-slate-100 object-cover"
                          />
                          <span className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-[9px] font-bold text-white">
                            {index + 1}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                            <span className="truncate">
                              {c.display_name.split(" ")[0]}
                            </span>
                            {c.is_verified && <VerifiedBadge size="sm" />}
                          </div>
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                            <span className="truncate text-[#FF5A36]">
                              @{c.username}
                            </span>
                            <span>·</span>
                            <Flame className="h-2.5 w-2.5 text-[#FF5A36] fill-[#FF5A36]" />
                            <span>{c.streak_days || 3}d</span>
                          </div>
                        </div>
                      </Link>

                      <div className="flex items-center gap-1 shrink-0">
                        {!isMe ? (
                          <button
                            type="button"
                            disabled={followBusyUsername === c.username}
                            onClick={(e) => handleToggleFollowCreator(e, c)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                              isFollowing
                                ? "border border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-600"
                                : "bg-slate-900 text-white hover:bg-[#FF5A36]"
                            }`}
                          >
                            {isFollowing ? (
                              <>
                                <UserCheck className="h-3 w-3 text-emerald-600" />
                                <span>
                                  {lang === "ar" ? "متابَع" : "Following"}
                                </span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3 w-3" />
                                <span>
                                  {lang === "ar" ? "متابعة" : "Follow"}
                                </span>
                              </>
                            )}
                          </button>
                        ) : (
                          <Link
                            href={`/u/${c.username}`}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                          >
                            {lang === "ar" ? "ملفي" : "You"}
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Trending Topics Compact Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>{lang === "ar" ? "مواضيع نشطة" : "Trending Channels"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "hot_takes", label: "#hot_takes" },
                  { id: "late_night", label: "#late_night" },
                  { id: "tech_career", label: "#tech_career" },
                  { id: "general", label: "#general" },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedTopic(ch.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    selectedTopic === ch.id
                      ? "bg-[#FF5A36] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* Modal for Answering Featured Prompt / Weekly Challenge */}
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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#FF5A36]">
                <Flame className="h-3.5 w-3.5 fill-[#FF5A36]" />
                <span>Answer Top Question · +25 Coins</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTopPrompt(null)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="text-lg font-bold text-slate-900 mb-4">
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#e94d2b] transition"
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
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#FF5A36]">
                  <Trophy className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Que.fm Creator Leaderboard
                  </h3>
                  <p className="text-[11px] font-medium text-slate-400">
                    Ranked by VIP Boost, Daily Streak &amp; Flame Coins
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
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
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
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {c.display_name}
                        </span>
                        {c.is_verified && <VerifiedBadge size="sm" />}
                        {c.is_boosted && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-[#FF5A36]">
                            <Zap className="h-2.5 w-2.5 fill-[#FF5A36]" />
                            <span>VIP</span>
                          </span>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5A36]">
                        <span>@{c.username}</span>
                        <span>·</span>
                        <Flame className="h-3 w-3 fill-[#FF5A36]" />
                        <span>{c.streak_days || 3}d</span>
                        <span>·</span>
                        <span>{c.coins_balance || 150} Coins</span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/u/${c.username}`}
                    onClick={() => setLeaderboardOpen(false)}
                    className="shrink-0 rounded-full bg-[#FF5A36] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#e94d2b]"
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
