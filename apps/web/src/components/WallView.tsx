"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QACardItem, UserPublicProfile } from "@voxa/shared";
import {
  ArrowUp,
  BarChart2,
  Bookmark,
  Check,
  Copy,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Mic,
  RefreshCw,
  Search,
  Send,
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
import { QACard } from "@/components/QACard";
import { VerifiedBadge } from "@/components/QueBadges";
import { StoryCardModal } from "@/components/StoryCardModal";
import { VoiceRecorderStudio } from "@/components/VoiceRecorderStudio";

const WALL_PAGE_SIZE = 20;

export function WallView() {
  const { lang, t } = useVoxaLang();
  const [creators, setCreators] = useState<UserPublicProfile[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [hasMoreFeed, setHasMoreFeed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "discover" | "voice" | "following" | "saved"
  >("discover");
  const [wallSearchQuery, setWallSearchQuery] = useState<string>("");
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [followBusyUsername, setFollowBusyUsername] = useState<string | null>(
    null
  );
  const [copiedMyLink, setCopiedMyLink] = useState(false);
  const [loading, setLoading] = useState(true);
  const [storyCardItem, setStoryCardItem] = useState<QACardItem | null>(null);

  // Live "New Posts Available" background poller state
  const [pendingFeedItems, setPendingFeedItems] = useState<QACardItem[] | null>(
    null
  );
  const [newPostsCount, setNewPostsCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Clean Wall Quick Post & 2-Option Poll Composer (with optional 15s Voice + Photo)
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
  const wallSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [publishingComposer, setPublishingComposer] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 520);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        wallSearchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setStoryCardItem(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
        setStatusMsg(
          lang === "ar" ? "تعذر رفع الصورة حالياً" : "Could not upload photo"
        );
        setTimeout(() => setStatusMsg(null), 3000);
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
      setStatusMsg(
        err instanceof Error ? err.message : "Could not publish post right now"
      );
      setTimeout(() => setStatusMsg(null), 3500);
    } finally {
      setPublishingComposer(false);
    }
  };

  const loadWallData = async (
    tab: "discover" | "voice" | "following" | "saved",
    query = wallSearchQuery
  ) => {
    setLoading(true);
    setPendingFeedItems(null);
    setNewPostsCount(0);
    try {
      const [usersData, feedData] = await Promise.all([
        voxaApi.listCreators(),
        voxaApi.getFeed(
          tab,
          undefined,
          query.trim() || undefined,
          WALL_PAGE_SIZE,
          0
        ),
      ]);
      setCreators(usersData);
      setFeed(feedData);
      setHasMoreFeed(feedData.length >= WALL_PAGE_SIZE);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMoreFeed = async () => {
    if (loadingMore || !hasMoreFeed) return;
    setLoadingMore(true);
    try {
      const more = await voxaApi.getFeed(
        activeTab,
        undefined,
        wallSearchQuery.trim() || undefined,
        WALL_PAGE_SIZE,
        feed.length
      );
      setFeed((prev) => {
        const existing = new Set(prev.map((item) => item.answer_id));
        const uniqueMore = more.filter((item) => !existing.has(item.answer_id));
        return [...prev, ...uniqueMore];
      });
      setHasMoreFeed(more.length >= WALL_PAGE_SIZE);
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadWallData(activeTab, wallSearchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [activeTab, wallSearchQuery]);

  // Lightweight background check every 30s for new Wall posts
  useEffect(() => {
    if (loading || activeTab === "saved" || wallSearchQuery.trim()) return;

    const interval = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const fresh = await voxaApi.getFeed(
          activeTab,
          undefined,
          undefined,
          WALL_PAGE_SIZE,
          0
        );
        if (!fresh || fresh.length === 0) return;
        const currentIds = new Set(feed.map((f) => f.answer_id));
        const unseen = fresh.filter((item) => !currentIds.has(item.answer_id));
        if (unseen.length > 0) {
          setPendingFeedItems(fresh);
          setNewPostsCount(unseen.length);
        }
      } catch {
        // ignore
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [loading, activeTab, wallSearchQuery, feed]);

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
        loadWallData("following", wallSearchQuery);
      }
    } catch {
      // ignore
    } finally {
      setFollowBusyUsername(null);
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
      <input
        ref={composerFileRef}
        type="file"
        accept="image/*"
        onChange={handleComposerPhotoSelect}
        className="hidden"
      />

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-bold text-[#FF5A36]">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Calm Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          {t.wall}
        </h1>
        <p className="text-xs font-medium text-slate-500">{t.wallSub}</p>
      </div>

      {/* Clean 2-Column Desktop Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        {/* LEFT / MAIN FEED COLUMN */}
        <div className="min-w-0 space-y-4">
          {/* Compact Post / Poll Composer */}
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
                    {lang === "ar" ? "خاطرة أو رأي" : "Post a Thought"}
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
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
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
                      : "Voice"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={uploadingComposerPhoto}
                  onClick={() => composerFileRef.current?.click()}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    composerPhotoUrl
                      ? "border-[#FF5A36] bg-orange-50 text-[#FF5A36]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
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
                        ? "عنوان قصير (اختياري)"
                        : "Optional headline"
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
                      ? "شارك فكرة أو ملاحظة صوتية مع الحائط..."
                      : "Share a thought or 15s voice note with the Wall..."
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
                      ? "سؤال التصويت (اختياري)"
                      : "Poll question (optional)"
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
                    placeholder={lang === "ar" ? "الخيار الأول (A)" : "Option A"}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                  />
                  <input
                    type="text"
                    dir="auto"
                    required
                    maxLength={42}
                    value={pollOptB}
                    onChange={(e) => setPollOptB(e.target.value)}
                    placeholder={lang === "ar" ? "الخيار الثاني (B)" : "Option B"}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                  />
                </div>
              </div>
            )}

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

          {/* Clean Tabs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex self-start rounded-full border border-slate-200 bg-white p-1 shadow-2xs">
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

            <div className="relative min-w-[190px]">
              <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={wallSearchInputRef}
                type="text"
                value={wallSearchQuery}
                onChange={(e) => setWallSearchQuery(e.target.value)}
                placeholder={
                  lang === "ar" ? "ابحث في الحائط..." : "Search Wall..."
                }
                className="w-full rounded-full border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
              />
              {wallSearchQuery && (
                <button
                  type="button"
                  onClick={() => setWallSearchQuery("")}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => loadWallData(activeTab, wallSearchQuery)}
              disabled={loading}
              title={lang === "ar" ? "تحديث الحائط" : "Refresh Wall"}
              aria-label="Refresh Wall"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Live "Show X new posts" Pill */}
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
                  </div>
                </div>
              ))}
            </div>
          ) : feed.length === 0 ? (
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
                      ? "تابع بعض صناع المحتوى أدناه لتظهر إجاباتهم هنا."
                      : "Follow creators below to see their answers here."
                    : lang === "ar"
                    ? "جرّب مسح البحث أو شارك رابطك لتبدأ التفاعل!"
                    : "Try clearing your search or share your Que.fm link!"}
                </p>
              </div>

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
                          href={`/@${c.username}`}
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
                              @{c.username}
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

              {(wallSearchQuery || activeTab !== "discover") && (
                <button
                  type="button"
                  onClick={() => {
                    setWallSearchQuery("");
                    setActiveTab("discover");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition"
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
                />
              ))}

              {hasMoreFeed && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={handleLoadMoreFeed}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-60 transition"
                  >
                    {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      {loadingMore
                        ? lang === "ar"
                          ? "جارٍ التحميل..."
                          : "Loading..."
                        : lang === "ar"
                        ? "تحميل المزيد"
                        : "Load more"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT / MINIMAL SIDEBAR RAIL */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          {currentUsername && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
              <div className="text-xs font-bold text-slate-900">
                {lang === "ar" ? "رابطك الشخصي" : "Your Que.fm Link"}
              </div>
              <p className="text-[11px] text-slate-500">
                {lang === "ar"
                  ? "شاركه مع أصدقائك لتستقبل أسئلة مجهولة."
                  : "Share it anywhere to receive anonymous questions."}
              </p>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/@${currentUsername}`;
                  navigator.clipboard?.writeText(url).catch(() => {});
                  setCopiedMyLink(true);
                  setTimeout(() => setCopiedMyLink(false), 2000);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF5A36] py-2 text-xs font-semibold text-white hover:bg-[#e94d2b] transition"
              >
                {copiedMyLink ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedMyLink
                    ? lang === "ar"
                      ? "تم نسخ الرابط"
                      : "Link Copied"
                    : `que.fm/@${currentUsername}`}
                </span>
              </button>
            </section>
          )}

          {creators.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-900">
                  {lang === "ar" ? "أشخاص للمتابعة" : "Creators to Follow"}
                </span>
                <Link
                  href="/following"
                  className="text-[11px] font-semibold text-[#FF5A36] hover:underline"
                >
                  {lang === "ar" ? "المتابَعون" : "Following"}
                </Link>
              </div>

              <div className="space-y-2.5">
                {creators.slice(0, 5).map((c) => {
                  const isMe =
                    Boolean(currentUsername) && c.username === currentUsername;
                  const isFollowing = Boolean(c.is_followed_by_me);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 hover:border-slate-200 hover:bg-white transition"
                    >
                      <Link
                        href={`/@${c.username}`}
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
                          {c.is_online !== false && (
                            <span
                              title={lang === "ar" ? "نشط الآن" : "Online now"}
                              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-bold text-slate-900">
                            <span className="truncate">
                              {c.display_name.split(" ")[0]}
                            </span>
                            {c.is_verified && <VerifiedBadge size="sm" />}
                          </div>
                          <div className="truncate text-[11px] font-medium text-[#FF5A36]">
                            @{c.username}
                          </div>
                        </div>
                      </Link>

                      {!isMe ? (
                        <button
                          type="button"
                          disabled={followBusyUsername === c.username}
                          onClick={(e) => handleToggleFollowCreator(e, c)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition shrink-0 ${
                            isFollowing
                              ? "border border-slate-200 bg-white text-slate-600"
                              : "bg-slate-900 text-white hover:bg-[#FF5A36]"
                          }`}
                        >
                          {isFollowing ? (
                            <span>{lang === "ar" ? "متابَع" : "Following"}</span>
                          ) : (
                            <span>{lang === "ar" ? "متابعة" : "Follow"}</span>
                          )}
                        </button>
                      ) : (
                        <Link
                          href={`/@${c.username}`}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shrink-0"
                        >
                          {lang === "ar" ? "ملفي" : "You"}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>

      <StoryCardModal
        card={storyCardItem}
        onClose={() => setStoryCardItem(null)}
      />

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="fixed bottom-20 end-4 sm:bottom-6 sm:end-6 z-30 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#FF5A36] transition"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span>{lang === "ar" ? "الأعلى" : "Top"}</span>
        </button>
      )}
    </div>
  );
}
