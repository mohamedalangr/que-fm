"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PROMPT_DECKS, QACardItem, UserPublicProfile } from "@voxa/shared";
import {
  ArrowUpRight,
  BarChart2,
  BarChart3,
  Camera,
  Check,
  Copy,
  Crown,
  Edit3,
  EyeOff,
  Flame,
  Hash,
  Heart,
  Link as LinkIcon,
  Loader2,
  Lock,
  MapPin,
  MessageCircleQuestion,
  MessageSquare,
  Pin,
  QrCode,
  Search,
  Send,
  Share2,
  Shuffle,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { AUTH_USER_KEY, getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { resolveProfileMode } from "@/lib/theme";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { QrCodeModal } from "@/components/QrCodeModal";
import { CreatorInsightsModal } from "@/components/CreatorInsightsModal";
import { ProfileMediaModal } from "@/components/ProfileMediaModal";
import { WeeklyRecapModal } from "@/components/WeeklyRecapModal";
import { VoiceWaveformPlayer } from "@/components/VoiceWaveformPlayer";
import { IncognitoAvatar } from "@/components/IncognitoAvatar";
import { EarnedBadgesRow, VerifiedBadge } from "@/components/QueBadges";

const PROFILE_PAGE_SIZE = 20;

export default function PublicProfileAskPage() {
  const params = useParams<{ username: string }>();
  const rawUsername = (params?.username || "layla").replace(/^@/, "");
  const { lang, t } = useVoxaLang();

  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [answers, setAnswers] = useState<QACardItem[]>([]);
  const [hasMoreAnswers, setHasMoreAnswers] = useState(false);
  const [loadingMoreAnswers, setLoadingMoreAnswers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    "avatar" | "cover" | null
  >(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
  } | null>(null);

  // Interactive Following & Followers List Modal State
  const [followingOpen, setFollowingOpen] = useState(false);
  const [followingList, setFollowingList] = useState<UserPublicProfile[]>([]);
  const [loadingFollowing, setLoadingFollowing] = useState(false);
  const [followersOpen, setFollowersOpen] = useState(false);
  const [followersList, setFollowersList] = useState<UserPublicProfile[]>([]);
  const [loadingFollowers, setLoadingFollowers] = useState(false);
  const [followersError, setFollowersError] = useState<string | null>(null);
  const [followBackBusy, setFollowBackBusy] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<"latest" | "top" | "bio">("latest");
  const [subFilter, setSubFilter] = useState<"all" | "answers" | "media">(
    "all"
  );

  // Unified Ask & 2-Option Versus Poll Composer on Profile
  const [askMode, setAskMode] = useState<"question" | "poll">("question");
  const [askExpanded, setAskExpanded] = useState(false);
  const [showPromptIdeas, setShowPromptIdeas] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [pollOptA, setPollOptA] = useState("");
  const [pollOptB, setPollOptB] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSuperAsk, setIsSuperAsk] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentReceipt, setSentReceipt] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [storyCardItem, setStoryCardItem] = useState<QACardItem | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);

  // Profile Upgrades: Prompt Deck selector, Answer Search/Topic Filter & Suggested Creators
  const [activeDeckId, setActiveDeckId] = useState<string>(
    Object.keys(PROMPT_DECKS)[0] || "unpopular_opinions"
  );
  const [answerSearch, setAnswerSearch] = useState("");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [similarCreators, setSimilarCreators] = useState<UserPublicProfile[]>(
    []
  );
  const [followBusyUser, setFollowBusyUser] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(AUTH_USER_KEY);
      if (raw) {
        try {
          setCurrentUser(JSON.parse(raw));
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const fetchProfileData = async (
    sortMode: "latest" | "top" = "latest",
    filterMode: "all" | "answers" | "media" = "all"
  ) => {
    setLoading(true);
    setNotFoundError(null);
    try {
      const [prof, ans] = await Promise.all([
        voxaApi.getProfile(rawUsername),
        voxaApi.getUserAnswers(
          rawUsername,
          sortMode,
          filterMode,
          PROFILE_PAGE_SIZE,
          0
        ),
      ]);
      setProfile(prof);
      setIsFollowing(Boolean(prof.is_followed_by_me));
      setAnswers(ans);
      setHasMoreAnswers(ans.length >= PROFILE_PAGE_SIZE);
    } catch (err: unknown) {
      setNotFoundError(
        err instanceof Error ? err.message : "Profile not found."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreAnswers = async () => {
    if (loadingMoreAnswers || !hasMoreAnswers) return;
    setLoadingMoreAnswers(true);
    try {
      const sortParam = mainTab === "top" ? "top" : "latest";
      const more = await voxaApi.getUserAnswers(
        rawUsername,
        sortParam,
        subFilter,
        PROFILE_PAGE_SIZE,
        answers.length
      );
      setAnswers((prev) => {
        const existing = new Set(prev.map((item) => item.answer_id));
        const uniqueMore = more.filter((item) => !existing.has(item.answer_id));
        return [...prev, ...uniqueMore];
      });
      setHasMoreAnswers(more.length >= PROFILE_PAGE_SIZE);
    } catch {
      // ignore
    } finally {
      setLoadingMoreAnswers(false);
    }
  };

  useEffect(() => {
    const sortParam = mainTab === "top" ? "top" : "latest";
    fetchProfileData(sortParam, subFilter);
  }, [rawUsername, mainTab, subFilter]);

  useEffect(() => {
    voxaApi
      .listCreators()
      .then((list) => {
        setSimilarCreators(
          list
            .filter(
              (c) =>
                c.username !== rawUsername &&
                (!currentUser || c.username !== currentUser.username)
            )
            .slice(0, 3)
        );
      })
      .catch(() => {});
  }, [rawUsername, currentUser?.username]);

  const handleToggleSimilarFollow = async (creator: UserPublicProfile) => {
    if (!getStoredToken()) {
      window.location.href = "/login";
      return;
    }
    setFollowBusyUser(creator.username);
    try {
      const res = await voxaApi.toggleFollow(creator.username);
      setSimilarCreators((prev) =>
        prev.map((c) =>
          c.username === creator.username
            ? { ...c, is_followed_by_me: res.following }
            : c
        )
      );
    } catch {
      // ignore
    } finally {
      setFollowBusyUser(null);
    }
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const cleanA = pollOptA.trim();
    const cleanB = pollOptB.trim();
    if (askMode === "question") {
      if (questionText.trim().length < 2) return;
    } else {
      if (!cleanA || !cleanB) return;
    }

    setSending(true);
    setSentReceipt(null);
    try {
      const computedBody =
        askMode === "question"
          ? questionText.trim()
          : `${questionText.trim() ? `${questionText.trim()}: ` : ""}${cleanA} vs ${cleanB}`;

      const res = await voxaApi.submitQuestion({
        recipient_username: profile.username,
        body: computedBody,
        is_anonymous: isAnonymous,
        question_mode: askMode === "poll" ? "versus" : "friend",
        poll_option_a: askMode === "poll" ? cleanA : undefined,
        poll_option_b: askMode === "poll" ? cleanB : undefined,
        is_super_ask: isSuperAsk,
      });
      playVoxaSfx(isSuperAsk ? "coin" : "success");
      setSentReceipt(res.message);
      if (res.vibe_shield_passed) {
        setQuestionText("");
        setPollOptA("");
        setPollOptB("");
        setIsSuperAsk(false);
      }
      setTimeout(() => setSentReceipt(null), 4000);
    } catch (err: unknown) {
      setSentReceipt(
        err instanceof Error ? err.message : "Failed to send question"
      );
    } finally {
      setSending(false);
    }
  };

  const handleRollRandomPrompt = () => {
    const allPrompts = Object.values(PROMPT_DECKS).flatMap((d) => d.prompts);
    const next = allPrompts[Math.floor(Math.random() * allPrompts.length)];
    setAskMode("question");
    setQuestionText(next);
  };

  const handleCopyProfileUrl = async () => {
    if (typeof window === "undefined" || !profile) return;
    const shareUrl = `${window.location.origin}/@${profile.username}`;
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      window.matchMedia("(max-width: 768px)").matches
    ) {
      try {
        await navigator.share({
          title: `${profile.display_name} (@${profile.username}) on Que.fm`,
          text: `Ask @${profile.username} anything anonymously on Que.fm`,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall back to clipboard
      }
    }
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleToggleFollow = async () => {
    if (!profile) return;
    const prevFollowing = isFollowing;
    const nextFollowing = !prevFollowing;
    setIsFollowing(nextFollowing);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            followers_count: Math.max(
              0,
              (prev.followers_count || 0) + (nextFollowing ? 1 : -1)
            ),
          }
        : prev
    );
    try {
      const res = await voxaApi.toggleFollow(profile.username);
      setIsFollowing(res.following);
    } catch {
      // keep optimistic state
    }
  };

  const handleSocialShare = (
    platform: "whatsapp" | "twitter" | "facebook" | "copy"
  ) => {
    if (typeof window === "undefined" || !profile) return;
    const shareUrl = `${window.location.origin}/@${profile.username}`;
    const text = `Ask me anything anonymously on Que.fm!`;
    if (platform === "whatsapp") {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(text + " " + shareUrl)}`,
        "_blank"
      );
    } else if (platform === "twitter") {
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(
          text
        )}&url=${encodeURIComponent(shareUrl)}`,
        "_blank"
      );
    } else if (platform === "facebook") {
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
          shareUrl
        )}`,
        "_blank"
      );
    } else {
      handleCopyProfileUrl();
    }
  };

  const handleOpenFollowingModal = async () => {
    if (!profile) return;
    setFollowingOpen(true);
    setLoadingFollowing(true);
    try {
      const list = await voxaApi.getMyFollowing();
      setFollowingList(list);
    } catch {
      setFollowingList([]);
    } finally {
      setLoadingFollowing(false);
    }
  };

  const handleOpenFollowersModal = async () => {
    if (!profile) return;
    setFollowersOpen(true);
    setLoadingFollowers(true);
    setFollowersError(null);
    try {
      const list = await voxaApi.getUserFollowers(profile.username);
      setFollowersList(list);
      setProfile((prev) =>
        prev ? { ...prev, followers_count: list.length } : prev
      );
    } catch (err: unknown) {
      setFollowersList([]);
      setFollowersError(
        err instanceof Error ? err.message : "Could not load followers list."
      );
    } finally {
      setLoadingFollowers(false);
    }
  };

  const handleToggleFollowerFollowBack = async (
    follower: UserPublicProfile
  ) => {
    if (!getStoredToken()) {
      window.location.href = "/login";
      return;
    }
    setFollowBackBusy(follower.username);
    try {
      const res = await voxaApi.toggleFollow(follower.username);
      setFollowersList((prev) =>
        prev.map((item) =>
          item.username === follower.username
            ? { ...item, is_followed_by_me: res.following }
            : item
        )
      );
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              following_count: Math.max(
                0,
                prev.following_count + (res.following ? 1 : -1)
              ),
            }
          : prev
      );
    } catch {
      // ignore
    } finally {
      setFollowBackBusy(null);
    }
  };

  const latestVoiceAnswer = useMemo(
    () => answers.find((a) => Boolean(a.audio_url) && !a.is_secret) || null,
    [answers]
  );

  const availableTopics = useMemo(() => {
    const tags = new Set<string>();
    for (const a of answers) {
      if (a.question_prompt_tag) tags.add(a.question_prompt_tag);
    }
    return Array.from(tags).slice(0, 6);
  }, [answers]);

  const filteredAnswers = useMemo(() => {
    const q = answerSearch.trim().toLowerCase();
    return answers.filter((a) => {
      if (selectedTopic !== "all" && a.question_prompt_tag !== selectedTopic) {
        return false;
      }
      if (!q) return true;
      return (
        (a.question_body || "").toLowerCase().includes(q) ||
        (a.text_body || "").toLowerCase().includes(q)
      );
    });
  }, [answers, answerSearch, selectedTopic]);

  if (loading && !profile) {
    return (
      <div className="space-y-4">
        <div className="h-64 animate-pulse rounded-3xl border border-slate-200 bg-white" />
        <div className="h-44 animate-pulse rounded-3xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (notFoundError || !profile) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-orange-200 bg-white p-8 text-center shadow-lg space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-black text-slate-900">
          {t.unclaimedTitle(rawUsername)}
        </h2>
        <p className="text-sm text-slate-500 leading-relaxed">
          {t.unclaimedSub(rawUsername)}
        </p>
        <div className="pt-2">
          <Link
            href={`/signup?username=${encodeURIComponent(rawUsername)}`}
            className="inline-flex items-center justify-center rounded-full bg-[#FF5A36] px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] transition"
          >
            {t.claimUsernameNow(rawUsername)}
          </Link>
        </div>
      </div>
    );
  }

  const isOwnProfile = currentUser?.username === profile.username;
  const totalLikes =
    profile.total_likes_count ??
    answers.reduce((acc, a) => acc + a.likes_count, 0);
  const mediaPhotos = answers
    .map((a) => a.photo_url)
    .filter((url): url is string => Boolean(url));

  const resolvedCover =
    voxaApi.resolveMediaUrl(profile.cover_url) ||
    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80";
  const resolvedAvatar =
    voxaApi.resolveMediaUrl(profile.avatar_url) ||
    `https://api.dicebear.com/9.x/glass/svg?seed=${profile.username}`;

  return (
    <div className="space-y-6">
      {/* Top Banner Header (Mobile-Fit & Desktop Responsive) */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative h-48 sm:h-56 w-full bg-slate-900">
          <img
            src={resolvedCover}
            alt="Cover"
            onClick={() =>
              setLightboxImage({
                url: resolvedCover,
                title: `${profile.display_name}'s Cover Banner`,
              })
            }
            className="h-full w-full cursor-pointer object-cover opacity-70 hover:opacity-80 transition"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/45 to-black/25" />

          {/* Top-Left Edit Cover Button (Own Profile Only) */}
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setMediaPickerTarget("cover")}
              className="absolute left-3 sm:left-4 top-3 sm:top-4 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-black/40 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-[#FF5A36] hover:border-[#FF5A36] transition"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {lang === "ar" ? "تعديل الغلاف" : "Edit Cover"}
              </span>
            </button>
          )}

          {/* Top-Right Action Buttons */}
          <div className="absolute right-3 sm:right-4 top-3 sm:top-4 flex items-center gap-1.5 sm:gap-2">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={() => setInsightsOpen(true)}
                  title="Insights"
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-white/40 bg-black/30 px-2.5 sm:px-3 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 transition"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span className="hidden sm:inline">
                    {lang === "ar" ? "الإحصائيات" : "Insights"}
                  </span>
                </button>
                <Link
                  href="/settings"
                  className="inline-flex h-8 items-center rounded-full border border-white/40 bg-black/30 px-3 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20 transition"
                >
                  {t.editProfile}
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`rounded-full px-3.5 sm:px-4 py-1.5 text-xs font-bold transition ${
                  isFollowing
                    ? "bg-white text-slate-900"
                    : "bg-[#FF5A36] text-white shadow-sm"
                }`}
              >
                {isFollowing ? t.followingBtn : t.followBtn}
              </button>
            )}

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              aria-label="Show Profile QR Code"
              title={t.qrCode}
              className="flex h-8 items-center gap-1 rounded-full border border-white/40 bg-black/30 px-2 sm:px-2.5 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/20"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.qrCode}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyProfileUrl}
              aria-label="Share profile link"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-black/30 text-white backdrop-blur-sm hover:bg-white/20"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Avatar with Mood Badge + @username + Display Name + Online Green Dot */}
          <div className="absolute bottom-3.5 sm:bottom-4 left-3.5 sm:left-5 right-3.5 sm:right-5 flex items-end justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
              <div className="relative shrink-0">
                <img
                  src={resolvedAvatar}
                  alt={profile.display_name}
                  onClick={() =>
                    setLightboxImage({
                      url: resolvedAvatar,
                      title: `@${profile.username} • Profile Picture`,
                    })
                  }
                  className="h-16 w-16 sm:h-24 sm:w-24 cursor-pointer rounded-full border-3 sm:border-4 border-white/90 bg-slate-800 object-cover shadow-xl hover:scale-105 transition"
                />
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget("avatar")}
                    title="Change Profile Picture"
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-[#FF5A36] text-white shadow-md ring-2 ring-slate-900 hover:bg-[#e94d2b] transition"
                  >
                    <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </button>
                ) : (
                  <span
                    title="Current Mood"
                    className="absolute -bottom-1 -right-1 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-amber-400 text-xs sm:text-base shadow-md ring-2 ring-slate-900"
                  >
                    {profile.mood_emoji || "😂"}
                  </span>
                )}
              </div>

              <div className="text-white min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 truncate">
                  <span className="truncate">@{profile.username}</span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 min-w-0">
                  <h1 className="truncate text-lg sm:text-2xl font-bold tracking-tight text-white">
                    {profile.display_name}
                  </h1>
                  {profile.is_verified && <VerifiedBadge size="md" />}
                  <span
                    title={profile.is_online !== false ? "Active now" : "Offline"}
                    className={`h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0 rounded-full ring-2 ring-slate-900 ${
                      profile.is_online !== false
                        ? "bg-emerald-400"
                        : "bg-slate-500"
                    }`}
                  />
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5 me-1">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        profile.is_online !== false
                          ? "bg-emerald-400"
                          : "bg-slate-400"
                      }`}
                    />
                    {profile.is_online !== false
                      ? lang === "ar"
                        ? "نشط"
                        : "Active"
                      : profile.last_active_at
                      ? (() => {
                          const mins = Math.max(
                            1,
                            Math.floor(
                              (Date.now() -
                                new Date(profile.last_active_at).getTime()) /
                                60000
                            )
                          );
                          if (mins < 60) {
                            return lang === "ar"
                              ? `نشط منذ ${mins} د`
                              : `Active ${mins}m ago`;
                          }
                          const hrs = Math.floor(mins / 60);
                          if (hrs < 24) {
                            return lang === "ar"
                              ? `نشط منذ ${hrs} س`
                              : `Active ${hrs}h ago`;
                          }
                          const days = Math.floor(hrs / 24);
                          return lang === "ar"
                            ? `نشط منذ ${days} ي`
                            : `Active ${days}d ago`;
                        })()
                      : lang === "ar"
                      ? "غير متصل"
                      : "Offline"}
                  </span>
                  {resolveProfileMode(profile.mood_emoji) && (
                    <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {lang === "ar"
                        ? resolveProfileMode(profile.mood_emoji)?.labelAr
                        : resolveProfileMode(profile.mood_emoji)?.label}
                    </span>
                  )}
                  <EarnedBadgesRow profile={profile} variant="dark" />
                </div>

                {profile.bio && (
                  <div className="mt-2 max-w-xl">
                    <p
                      className={`text-xs sm:text-sm text-slate-200/95 leading-relaxed ${
                        bioExpanded ? "" : "line-clamp-2"
                      }`}
                    >
                      {profile.bio}
                    </p>
                    {profile.bio.length > 90 && (
                      <button
                        type="button"
                        onClick={() => setBioExpanded((prev) => !prev)}
                        className="mt-0.5 text-[11px] font-bold text-[#FF5A36] hover:underline"
                      >
                        {bioExpanded
                          ? lang === "ar"
                            ? "عرض أقل"
                            : "Show less"
                          : lang === "ar"
                          ? "عرض المزيد"
                          : "Read more"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile 3-Stat Bar */}
        <div className="border-b border-slate-100 bg-white px-5 py-3.5 lg:hidden">
          <div className="grid grid-cols-3 text-center">
            <div>
              <div className="text-base font-black text-slate-900">
                {profile.answered_count}
              </div>
              <div className="text-xs text-slate-400">{t.postsStat}</div>
            </div>
            {isOwnProfile ? (
              <button
                type="button"
                onClick={handleOpenFollowersModal}
                className="hover:bg-slate-50 rounded-xl transition"
              >
                <div className="text-base font-bold text-slate-900">
                  {profile.followers_count}
                </div>
                <div className="text-xs text-[#FF5A36] font-semibold">
                  {t.followersStat} ↗
                </div>
              </button>
            ) : (
              <div>
                <div className="text-base font-bold text-slate-900">
                  {profile.followers_count}
                </div>
                <div className="text-xs text-slate-400">
                  {t.followersStat}
                </div>
              </div>
            )}
            {isOwnProfile ? (
              <button
                type="button"
                onClick={handleOpenFollowingModal}
                className="hover:bg-slate-50 rounded-xl transition"
              >
                <div className="text-base font-black text-slate-900">
                  {profile.following_count}
                </div>
                <div className="text-xs text-[#FF5A36] font-bold">
                  Following ↗
                </div>
              </button>
            ) : (
              <div>
                <div className="text-base font-black text-slate-900">
                  {totalLikes}
                </div>
                <div className="text-xs text-slate-400">{t.likesStat}</div>
              </div>
            )}
          </div>
        </div>
        {/* Quick Link Copy + Owner Recap Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-2.5">
          <button
            type="button"
            onClick={handleCopyProfileUrl}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#FF5A36]" />
            )}
            <span>
              {copiedLink
                ? lang === "ar"
                  ? "تم النسخ"
                  : "Link Copied"
                : `que.fm/@${profile.username}`}
            </span>
          </button>

          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setRecapOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <Sparkles className="h-3 w-3 text-[#FF5A36]" />
              <span>{lang === "ar" ? "ملخصي الأسبوعي" : "My Recap"}</span>
            </button>
          )}
        </div>
      </section>

      {/* Latest Voice Reply Spotlight */}
      {latestVoiceAnswer?.audio_url && (
        <section className="rounded-2xl border border-orange-200/80 bg-white p-4 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Volume2 className="h-4 w-4 text-[#FF5A36]" />
              <span>
                {lang === "ar"
                  ? `أحدث رد صوتي من @${profile.username}`
                  : `Latest Voice Reply from @${profile.username}`}
              </span>
            </span>
            <Link
              href={`/q/${latestVoiceAnswer.answer_id}`}
              className="text-[11px] font-semibold text-[#FF5A36] hover:underline"
            >
              {lang === "ar" ? "فتح البطاقة ←" : "Open Card →"}
            </Link>
          </div>
          <p className="text-xs font-medium text-slate-600 line-clamp-1">
            &ldquo;{latestVoiceAnswer.question_body}&rdquo;
          </p>
          <VoiceWaveformPlayer
            audioUrl={latestVoiceAnswer.audio_url}
            durationSec={latestVoiceAnswer.audio_duration_sec}
            peaks={latestVoiceAnswer.waveform_peaks}
          />
        </section>
      )}

      {/* 24-Hour Live AMA Event Topic Banner */}
      {profile.ama_topic && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-orange-50/70 px-4 py-3 text-slate-900 shadow-xs">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <span className="rounded-full bg-[#FF5A36] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Live AMA
            </span>
            <span>{profile.ama_topic}</span>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Ends in 23h 42m
          </span>
        </div>
      )}

      {/* Desktop 2-Column Layout (Left = One Unified Ask Box + Tabs + Feed, Right = 3 Stat Circles + About Sidebar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 min-w-0 space-y-4">
          {/* Clean Primary Ask CTA (expands Ask Box on click) */}
          {!askExpanded ? (
            <button
              type="button"
              onClick={() => setAskExpanded(true)}
              className="w-full rounded-full bg-[#FF5A36] py-3 px-6 text-sm font-extrabold text-white shadow-sm hover:bg-[#e84e2c] transition flex items-center justify-center gap-2"
            >
              <MessageCircleQuestion className="h-4 w-4" />
              <span>
                {isOwnProfile
                  ? lang === "ar"
                    ? "اسأل نفسك"
                    : "Ask yourself"
                  : lang === "ar"
                  ? `اسأل @${profile.username}`
                  : `Ask @${profile.username}`}
              </span>
            </button>
          ) : (
          /* Unified Ask & 2-Option Poll Box */
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-slate-900 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setAskMode("question")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    askMode === "question"
                      ? "bg-[#FF5A36] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <MessageCircleQuestion className="h-3.5 w-3.5" />
                  <span>
                    {isOwnProfile
                      ? lang === "ar"
                        ? "اسأل نفسك"
                        : "Ask Yourself"
                      : lang === "ar"
                      ? `اسأل ${profile.display_name.split(" ")[0]}`
                      : `Ask ${profile.display_name.split(" ")[0]}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAskMode("poll")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    askMode === "poll"
                      ? "bg-[#FF5A36] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  <span>{lang === "ar" ? "تصويت مقارن" : "Send a Poll"}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleRollRandomPrompt}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] active:scale-95 transition"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>{lang === "ar" ? "فكرة عشوائية" : "Random idea"}</span>
              </button>
            </div>

            <form onSubmit={handleAskSubmit} className="space-y-3">
              {askMode === "question" ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 focus-within:border-[#FF5A36] focus-within:bg-white transition">
                  <input
                    type="text"
                    dir="auto"
                    maxLength={300}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "ماذا، متى، لماذا... اكتب سؤالك"
                        : "What, when, why... ask anything"
                    }
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || questionText.trim().length < 2}
                    aria-label="Send question"
                    style={{
                      backgroundColor: "var(--que-accent, #FF5A36)",
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white hover:opacity-90 active:scale-95 disabled:opacity-40 transition"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    dir="auto"
                    maxLength={120}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? "سؤال التصويت (اختياري — مثال: أيهما تختار؟)"
                        : "Optional poll prompt (e.g. Which one wins for you?)"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                    <input
                      type="text"
                      dir="auto"
                      required
                      maxLength={42}
                      value={pollOptA}
                      onChange={(e) => setPollOptA(e.target.value)}
                      placeholder={
                        lang === "ar" ? "الخيار الأول (A)" : "Option A"
                      }
                      className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      dir="auto"
                      required
                      maxLength={42}
                      value={pollOptB}
                      onChange={(e) => setPollOptB(e.target.value)}
                      placeholder={
                        lang === "ar" ? "الخيار الثاني (B)" : "Option B"
                      }
                      className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        sending || !pollOptA.trim() || !pollOptB.trim()
                      }
                      style={{
                        backgroundColor: "var(--que-accent, #FF5A36)",
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 transition"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{lang === "ar" ? "إرسال" : "Send Poll"}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(!isAnonymous)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                      isAnonymous
                        ? "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {isAnonymous ? (
                      <EyeOff className="h-3.5 w-3.5 text-violet-600" />
                    ) : (
                      <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    <span>
                      {isAnonymous
                        ? lang === "ar"
                          ? "سؤال مجهول"
                          : "Asking Anonymously"
                        : lang === "ar"
                        ? `علني باسم @${currentUser?.username || "guest"}`
                        : `Public as @${currentUser?.username || "guest"}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSuperAsk(!isSuperAsk)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition active:scale-95 ${
                      isSuperAsk
                        ? "border-amber-300 bg-gradient-to-r from-amber-400 to-[#FF5A36] text-white shadow-md shadow-amber-500/25"
                        : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    }`}
                  >
                    <Crown className="h-3.5 w-3.5" />
                    <span>VIP Super Ask</span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">
                      25
                      <Flame className="h-3 w-3 text-[#FF5A36]" />
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 ms-auto">
                  <button
                    type="button"
                    onClick={() => setShowPromptIdeas((v) => !v)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                  >
                    {showPromptIdeas
                      ? lang === "ar"
                        ? "إخفاء الأفكار"
                        : "Hide ideas"
                      : lang === "ar"
                      ? "أفكار"
                      : "Ideas"}
                  </button>
                  <span className="font-mono text-[11px] font-semibold text-slate-400">
                    {lang === "ar"
                      ? `${300 - questionText.length}`
                      : `${300 - questionText.length}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAskExpanded(false)}
                    aria-label="Close"
                    className="rounded-full px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:text-slate-700"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {showPromptIdeas && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {Object.entries(PROMPT_DECKS).map(([deckId, deck]) => (
                    <button
                      key={deckId}
                      type="button"
                      onClick={() => setActiveDeckId(deckId)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                        activeDeckId === deckId
                          ? "bg-[#FF5A36] text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                      }`}
                    >
                      {deck.title}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    PROMPT_DECKS[activeDeckId as keyof typeof PROMPT_DECKS]
                      ?.prompts || []
                  )
                    .slice(0, 3)
                    .map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          setAskMode("question");
                          setQuestionText(chip);
                        }}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36] transition text-start"
                      >
                        {chip}
                      </button>
                    ))}
                </div>
              </div>
              )}
            </form>

            {sentReceipt && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                <span>{sentReceipt}</span>
              </p>
            )}
          </div>
          )}

          {/* Profile Main Tabs (Latest | Top | Bio) + Sub-Filter Pills */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="grid grid-cols-3 border-b border-slate-200 text-center">
              <button
                type="button"
                onClick={() => setMainTab("latest")}
                className={`py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 transition ${
                  mainTab === "latest"
                    ? "border-[#FF5A36] text-slate-900"
                    : "border-transparent text-slate-400 hover:text-slate-700"
                }`}
              >
                {lang === "ar" ? "الأحدث" : "Latest"}
              </button>
              <button
                type="button"
                onClick={() => setMainTab("top")}
                className={`py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 transition ${
                  mainTab === "top"
                    ? "border-[#FF5A36] text-slate-900"
                    : "border-transparent text-slate-400 hover:text-slate-700"
                }`}
              >
                {lang === "ar" ? "الأكثر تفاعلاً" : "Top"}
              </button>
              <button
                type="button"
                onClick={() => setMainTab("bio")}
                className={`py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider border-b-2 transition ${
                  mainTab === "bio"
                    ? "border-[#FF5A36] text-slate-900"
                    : "border-transparent text-slate-400 hover:text-slate-700"
                }`}
              >
                {lang === "ar" ? "النبذة" : "Bio"}
              </button>
            </div>

            {mainTab !== "bio" && (
              <div className="space-y-2.5 bg-slate-50/70 p-2.5">
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: "all", label: lang === "ar" ? "الكل" : "All" },
                      {
                        id: "answers",
                        label: lang === "ar" ? "الإجابات" : "Answers",
                      },
                      {
                        id: "media",
                        label:
                          lang === "ar"
                            ? "الصوت والصور"
                            : "Voice & Photopolls",
                      },
                    ] as const
                  ).map((pil) => (
                    <button
                      key={pil.id}
                      type="button"
                      onClick={() => setSubFilter(pil.id)}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                        subFilter === pil.id
                          ? "bg-white text-slate-900 shadow-xs border border-slate-200/80"
                          : "text-slate-400 hover:text-slate-700"
                      }`}
                    >
                      {pil.label}
                    </button>
                  ))}
                </div>

                {answers.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={answerSearch}
                        onChange={(e) => setAnswerSearch(e.target.value)}
                        placeholder={
                          lang === "ar"
                            ? "ابحث في إجابات الملف..."
                            : "Search this profile's answers..."
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                      />
                      {answerSearch && (
                        <button
                          type="button"
                          onClick={() => setAnswerSearch("")}
                          className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {availableTopics.length > 0 && (
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTopic("all")}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                            selectedTopic === "all"
                              ? "bg-slate-900 text-white"
                              : "border border-slate-200 bg-white text-slate-600 hover:border-[#FF5A36]"
                          }`}
                        >
                          All
                        </button>
                        {availableTopics.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSelectedTopic(tag)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                              selectedTopic === tag
                                ? "bg-slate-900 text-white"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-[#FF5A36]"
                            }`}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {mainTab === "bio" ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  About @{profile.username}
                </h3>
                <Link
                  href="/settings"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A36] hover:underline"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit profile</span>
                </Link>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {profile.bio}
              </p>
              <div className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  <span>{profile.location || "Cairo • Dubai"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <LinkIcon className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="truncate font-bold text-[#FF5A36]">
                    {profile.website_url || `que.fm/@${profile.username}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Hash className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="font-bold text-[#FF5A36]">
                    {profile.hashtags || "#design #music #late_night #quefm"}
                  </span>
                </div>
              </div>
            </div>
          ) : filteredAnswers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
              <h3 className="text-base font-extrabold text-slate-900">
                {answers.length === 0
                  ? lang === "ar"
                    ? "لم تجب على أي أسئلة بعد"
                    : "You haven't answered any questions yet"
                  : lang === "ar"
                  ? "لا توجد إجابات مطابقة"
                  : "No matching answers found"}
              </h3>
              <p className="text-sm text-slate-500">
                {answers.length === 0
                  ? lang === "ar"
                    ? "شارك ملفك الشخصي لتبدأ في استقبال الأسئلة!"
                    : "Share your profile to get questions!"
                  : lang === "ar"
                  ? "جرّب مسح البحث أو تغيير الموضوع."
                  : "Try clearing your search or switching topics."}
              </p>

              {answers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setAnswerSearch("");
                    setSelectedTopic("all");
                  }}
                  className="inline-flex items-center justify-center rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                >
                  {lang === "ar" ? "إعادة ضبط الفلاتر" : "Reset Filters"}
                </button>
              ) : (
                <div className="mx-auto grid max-w-sm grid-cols-4 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSocialShare("facebook")}
                  className="rounded-lg bg-[#4267B2] py-2.5 text-xs font-black text-white hover:opacity-90"
                >
                  f
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("twitter")}
                  className="rounded-lg bg-[#1DA1F2] py-2.5 text-xs font-black text-white hover:opacity-90"
                >
                  𝕏
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("whatsapp")}
                  className="rounded-lg bg-[#25D366] py-2.5 text-xs font-black text-white hover:opacity-90"
                >
                  WA
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("copy")}
                  className="rounded-lg bg-slate-400 py-2.5 text-xs font-black text-white hover:opacity-90"
                >
                  •••
                </button>
              </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {[...filteredAnswers]
                .sort(
                  (a, b) =>
                    Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned))
                )
                .map((item) => (
                  <div key={item.answer_id} className="space-y-1.5">
                    {item.is_pinned && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-[#FF5A36]">
                        <Pin className="h-3 w-3" />
                        <span>
                          {lang === "ar" ? "إجابة مثبّتة" : "Pinned Highlight"}
                        </span>
                      </div>
                    )}
                    <QACard
                      item={item}
                      onOpenStoryModal={(c) => setStoryCardItem(c)}
                      onPinChange={() =>
                        fetchProfileData(
                          mainTab === "top" ? "top" : "latest",
                          subFilter
                        )
                      }
                    />
                  </div>
                ))}

              {hasMoreAnswers && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={handleLoadMoreAnswers}
                    disabled={loadingMoreAnswers}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-60 transition"
                  >
                    {loadingMoreAnswers && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>
                      {loadingMoreAnswers
                        ? lang === "ar"
                          ? "جارٍ التحميل..."
                          : "Loading..."
                        : lang === "ar"
                        ? "تحميل المزيد من الإجابات"
                        : "Load more answers"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 Columns on Desktop (Image 2 Laptop Right Sidebar) */}
        <aside className="hidden lg:block lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-3 text-center">
              <div className="flex flex-col items-center">
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-cyan-400 text-white shadow-sm">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <span className="text-lg font-black text-slate-900">
                  {profile.answered_count}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {t.postsStat}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#FF5A36] text-white shadow-sm">
                  <Heart className="h-5 w-5 fill-current" />
                </div>
                <span className="text-lg font-black text-slate-900">
                  {totalLikes}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  {t.likesStat}
                </span>
              </div>

              {isOwnProfile ? (
                <button
                  type="button"
                  onClick={handleOpenFollowersModal}
                  className="flex flex-col items-center rounded-xl p-1 hover:bg-slate-50 transition"
                >
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-purple-600 text-white shadow-sm">
                    <UserPlus className="h-5 w-5" />
                  </div>
                  <span className="text-lg font-black text-slate-900">
                    {profile.followers_count}
                  </span>
                  <span className="text-[11px] font-semibold text-[#FF5A36]">
                    {t.followersStat} ↗
                  </span>
                </button>
              ) : (
                <div className="flex flex-col items-center p-1">
                  <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-purple-600 text-white shadow-sm">
                    <UserPlus className="h-5 w-5" />
                  </div>
                  <span className="text-lg font-black text-slate-900">
                    {profile.followers_count}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {t.followersStat}
                  </span>
                </div>
              )}
            </div>
            {isOwnProfile && (
              <button
                type="button"
                onClick={handleOpenFollowingModal}
                className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:bg-white hover:text-[#FF5A36] transition"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Users className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>{lang === "ar" ? "أتابعهم" : "Following"}</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                    {profile.following_count}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                </span>
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {lang === "ar" ? "نبذة:" : "About:"}
              </h3>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A36] hover:underline"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t.editProfile}</span>
              </Link>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {profile.bio}
            </p>

            <div className="space-y-2 text-xs pt-1">
              <div className="flex items-center gap-2 text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{profile.location || "Cairo • Dubai"}</span>
              </div>

              <div className="flex items-center gap-2">
                <LinkIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <Link
                  href={`/@${profile.username}`}
                  className="truncate font-bold text-[#FF5A36] hover:underline"
                >
                  {profile.website_url || `que.fm/@${profile.username}`}
                </Link>
              </div>

              <div className="flex items-start gap-2">
                <Hash className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span className="font-bold text-[#FF5A36]">
                  {profile.hashtags || "#design #music #late_night #quefm"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-2">
              {(mediaPhotos.length > 0
                ? mediaPhotos.map((u) => voxaApi.resolveMediaUrl(u) || u)
                : [
                    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=300&q=80",
                    "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=300&q=80",
                    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=300&q=80",
                  ]
              )
                .slice(0, 3)
                .map((imgUrl, i) => (
                  <div
                    key={i}
                    className="relative aspect-square overflow-hidden rounded-lg bg-slate-100"
                  >
                    <img
                      src={imgUrl}
                      alt="Media thumbnail"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-[11px] font-bold text-slate-400 mb-2">
                Share profile to get questions
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSocialShare("facebook")}
                  className="rounded-lg bg-[#4267B2] py-1.5 text-xs font-black text-white"
                >
                  f
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("twitter")}
                  className="rounded-lg bg-[#1DA1F2] py-1.5 text-xs font-black text-white"
                >
                  𝕏
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("whatsapp")}
                  className="rounded-lg bg-[#25D366] py-1.5 text-xs font-black text-white"
                >
                  WA
                </button>
                <button
                  type="button"
                  onClick={() => handleSocialShare("copy")}
                  className="rounded-lg bg-slate-200 py-1.5 text-xs font-black text-slate-700"
                >
                  {copiedLink ? "✓" : "Copy"}
                </button>
              </div>
            </div>
          </div>

          {similarCreators.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  {lang === "ar" ? "صناع محتوى آخرون" : "More on Que.fm"}
                </h3>
                <Link
                  href="/wall"
                  className="text-xs font-semibold text-[#FF5A36] hover:underline"
                >
                  {lang === "ar" ? "الحائط" : "Explore"}
                </Link>
              </div>
              <div className="space-y-2.5">
                {similarCreators.map((c) => {
                  const followingThis = Boolean(c.is_followed_by_me);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2"
                    >
                      <Link
                        href={`/@${c.username}`}
                        className="flex items-center gap-2 min-w-0 flex-1"
                      >
                        <img
                          src={
                            voxaApi.resolveMediaUrl(c.avatar_url) ||
                            `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                          }
                          alt={c.display_name}
                          className="h-8 w-8 rounded-full border border-slate-200 object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                            <span className="truncate">{c.display_name}</span>
                            {c.is_verified && <VerifiedBadge size="sm" />}
                          </div>
                          <div className="truncate text-[11px] text-[#FF5A36]">
                            @{c.username}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={followBusyUser === c.username}
                        onClick={() => handleToggleSimilarFollow(c)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition shrink-0 ${
                          followingThis
                            ? "border border-slate-200 bg-white text-slate-600"
                            : "bg-slate-900 text-white hover:bg-[#FF5A36]"
                        }`}
                      >
                        {followingThis ? "Following" : "Follow"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      <StoryCardModal
        card={storyCardItem}
        onClose={() => setStoryCardItem(null)}
      />

      <QrCodeModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        user={profile}
      />

      <CreatorInsightsModal
        isOpen={insightsOpen}
        onClose={() => setInsightsOpen(false)}
        username={profile.username}
      />

      <ProfileMediaModal
        isOpen={mediaPickerTarget !== null}
        target={mediaPickerTarget || "avatar"}
        onClose={() => setMediaPickerTarget(null)}
        onUpdated={(updatedUser) => {
          setProfile(updatedUser);
          setCurrentUser(updatedUser);
        }}
      />

      <WeeklyRecapModal
        isOpen={recapOpen}
        onClose={() => setRecapOpen(false)}
        user={profile}
      />

      {/* Clickable Full-Size Avatar / Cover Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full overflow-hidden rounded-3xl border border-white/20 bg-slate-900 shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 text-white">
              <span className="text-xs font-extrabold">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-full bg-white/10 p-1.5 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-h-[75vh] w-full object-contain bg-black"
            />
          </div>
        </div>
      )}

      {/* Interactive Followers List Modal */}
      {followersOpen && (
        <div
          onClick={() => setFollowersOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {lang === "ar"
                    ? `متابعو @${profile.username} (${
                        loadingFollowers
                          ? profile.followers_count
                          : followersList.length
                      })`
                    : `Followers of @${profile.username} (${
                        loadingFollowers
                          ? profile.followers_count
                          : followersList.length
                      })`}
                </h3>
                <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Lock className="h-3 w-3" />
                  <span>
                    {lang === "ar" ? "مرئي لك فقط" : "Only visible to you"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFollowersOpen(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {loadingFollowers ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  {lang === "ar" ? "جارٍ التحميل..." : "Loading followers..."}
                </div>
              ) : followersError ? (
                <div className="py-6 text-center space-y-2.5">
                  <p className="text-xs font-medium text-rose-600">
                    {followersError}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenFollowersModal}
                    className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF5A36] transition"
                  >
                    {lang === "ar" ? "إعادة المحاولة" : "Retry"}
                  </button>
                </div>
              ) : followersList.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  {lang === "ar"
                    ? "لا يوجد متابِعون بعد."
                    : "No followers yet."}
                </div>
              ) : (
                followersList.map((f) => {
                  const followingBack = Boolean(f.is_followed_by_me);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5 hover:border-slate-200 hover:bg-white transition"
                    >
                      <Link
                        href={`/@${f.username}`}
                        onClick={() => setFollowersOpen(false)}
                        className="flex items-center gap-2.5 min-w-0 flex-1"
                      >
                        <img
                          src={
                            voxaApi.resolveMediaUrl(f.avatar_url) ||
                            `https://api.dicebear.com/9.x/glass/svg?seed=${f.username}`
                          }
                          alt={f.display_name}
                          className="h-9 w-9 rounded-full border border-slate-200 object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                            <span className="truncate">{f.display_name}</span>
                            {f.is_verified && <VerifiedBadge size="sm" />}
                          </div>
                          <div className="truncate text-[11px] font-medium text-[#FF5A36]">
                            @{f.username}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={followBackBusy === f.username}
                        onClick={() => handleToggleFollowerFollowBack(f)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition shrink-0 ${
                          followingBack
                            ? "border border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-600"
                            : "bg-[#FF5A36] text-white hover:bg-[#e94d2b]"
                        }`}
                      >
                        {followingBack
                          ? lang === "ar"
                            ? "متابَع"
                            : "Following"
                          : lang === "ar"
                          ? "رد المتابعة"
                          : "Follow Back"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Following List Modal */}
      {followingOpen && (
        <div
          onClick={() => setFollowingOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {lang === "ar"
                    ? `الأشخاص الذين تتابعهم (${followingList.length})`
                    : `People You Follow (${followingList.length})`}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {lang === "ar"
                    ? "الحسابات التي اخترت متابعتها على Que.fm"
                    : "Accounts you follow on Que.fm"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFollowingOpen(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingFollowing ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {lang === "ar"
                  ? "جارٍ تحميل قائمة المتابَعين..."
                  : "Loading your following list..."}
              </div>
            ) : followingList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {lang === "ar"
                  ? "لا تتابع أحداً بعد. استكشف الحائط لمتابعة أصدقائك!"
                  : "You aren't following anyone yet. Explore the Wall to follow friends!"}
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 my-2">
                {followingList.map((fUser) => (
                  <div
                    key={fUser.id}
                    className="flex items-center justify-between py-2.5 px-2 hover:bg-slate-50 rounded-xl transition"
                  >
                    <Link
                      href={`/@${fUser.username}`}
                      onClick={() => setFollowingOpen(false)}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <img
                        src={
                          voxaApi.resolveMediaUrl(fUser.avatar_url) ||
                          `https://api.dicebear.com/9.x/glass/svg?seed=${fUser.username}`
                        }
                        alt={fUser.display_name}
                        className="h-10 w-10 rounded-full border border-slate-200 object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-900">
                          {fUser.display_name}
                        </div>
                        <div className="text-[11px] font-semibold text-[#FF5A36]">
                          @{fUser.username}
                        </div>
                      </div>
                    </Link>

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await voxaApi.toggleFollow(fUser.username);
                          setFollowingList((prev) =>
                            prev.filter((u) => u.id !== fUser.id)
                          );
                          fetchProfileData(
                            mainTab === "top" ? "top" : "latest",
                            subFilter
                          );
                        } catch {
                          // ignore
                        }
                      }}
                      className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-600 transition"
                    >
                      {lang === "ar" ? "إلغاء المتابعة" : "Unfollow"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
