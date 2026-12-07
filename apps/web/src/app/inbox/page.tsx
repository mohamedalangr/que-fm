"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnswerType,
  CardTheme,
  QACardItem,
  QuestionInboxItem,
  QuestionStatus,
  UserPublicProfile,
  VibeFilterLevel,
} from "@voxa/shared";
import {
  Archive,
  BarChart2,
  BarChart3,
  CheckCircle2,
  Clock,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Gift,
  Image as ImageIcon,
  Inbox,
  LogIn,
  Megaphone,
  MessageSquareReply,
  Palette,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  AUTH_USER_KEY,
  getStoredToken,
  voxaApi,
} from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { VoiceRecorderStudio } from "@/components/VoiceRecorderStudio";
import { StoryCardModal } from "@/components/StoryCardModal";
import { StoryLinkStickerModal } from "@/components/StoryLinkStickerModal";
import { CreatorInsightsModal } from "@/components/CreatorInsightsModal";
import { IncognitoAvatar } from "@/components/IncognitoAvatar";

const REPLY_CARD_THEMES: Array<{
  id: CardTheme;
  label: string;
  swatch: string;
}> = [
  { id: "sunset-glow", label: "Coral", swatch: "#FF5A36" },
  { id: "neon-pulse", label: "Violet", swatch: "#c026d3" },
  { id: "cyber-mint", label: "Mint", swatch: "#10b981" },
  { id: "midnight", label: "Midnight", swatch: "#6366f1" },
  { id: "minimal-mono", label: "Mono", swatch: "#18181b" },
];

export default function CreatorInboxPage() {
  const { lang, t } = useVoxaLang();
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [statusTab, setStatusTab] = useState<QuestionStatus>("pending");
  const [modePill, setModePill] = useState<
    "all" | "vip" | "friend" | "shoutout" | "personal"
  >("all");
  const [inboxQuery, setInboxQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "vip">("newest");
  const [questions, setQuestions] = useState<QuestionInboxItem[]>([]);
  const [threadReplies, setThreadReplies] = useState<
    Array<{
      id: string;
      answer_id: string;
      question_body: string;
      author_label: string;
      body: string;
      created_at: string;
      is_approved?: boolean;
    }>
  >([]);
  const [replyingToThreadId, setReplyingToThreadId] = useState<string | null>(null);
  const [inlineThreadReply, setInlineThreadReply] = useState("");
  const [sendingInlineReply, setSendingInlineReply] = useState(false);
  const [selfQuestionBody, setSelfQuestionBody] = useState("");
  const [sendingSelfQuestion, setSendingSelfQuestion] = useState(false);
  const [inboxSectionTab, setInboxSectionTab] = useState<"questions" | "threads">("questions");
  const [showMoreAnswerOptions, setShowMoreAnswerOptions] = useState(false);
  const [loading, setLoading] = useState(true);

  // Reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [textReply, setTextReply] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [replyCardTheme, setReplyCardTheme] =
    useState<CardTheme>("sunset-glow");
  const [isSecretReply, setIsSecretReply] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [togglingPause, setTogglingPause] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setReplyingToId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [voicePayload, setVoicePayload] = useState<{
    audioBase64: string;
    durationSec: number;
    peaks: number[];
    fileExt: string;
  } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [rollingRandom, setRollingRandom] = useState(false);
  const [publishedStoryCard, setPublishedStoryCard] =
    useState<QACardItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showCoinsModal, setShowCoinsModal] = useState(false);
  const [showStickerModal, setShowStickerModal] = useState(false);
  const [showInsightsModal, setShowInsightsModal] = useState(false);
  const [expandedClueId, setExpandedClueId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const loadInbox = async (filter: QuestionStatus, mode: string) => {
    setLoading(true);
    try {
      const token = getStoredToken();
      if (!token) {
        setIsUnauthenticated(true);
        setCurrentUser(null);
        setQuestions([]);
        return;
      }

      setIsUnauthenticated(false);
      const me = await voxaApi.getMe();
      setCurrentUser(me);
      setReplyCardTheme(me.theme_preference || "sunset-glow");
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(me));
      }

      const [items, myAnswers] = await Promise.all([
        voxaApi.getInbox(filter, mode),
        voxaApi.getUserAnswers(me.username, "latest", "all").catch(() => []),
      ]);
      setQuestions(items);
      const replies = myAnswers
        .flatMap((ans) =>
          (ans.comments || [])
            .filter((c) => c.author_label !== `@${me.username}`)
            .map((c) => ({
              ...c,
              question_body: ans.question_body,
              answer_id: ans.answer_id,
            }))
        )
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        .slice(0, 20);
      setThreadReplies(replies);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("voxa-inbox-change"));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const isAuthErr =
        msg.includes("401") ||
        msg.includes("unauthorized") ||
        msg.includes("credentials") ||
        msg.includes("token");
      if (isAuthErr) {
        setIsUnauthenticated(true);
        setCurrentUser(null);
      } else {
        showToast(
          lang === "ar"
            ? "تعذر الاتصال مؤقتاً، حاول مجدداً."
            : "Temporary connection issue — pull or refresh to retry."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox(statusTab, modePill);
    const onAuthChange = () => loadInbox(statusTab, modePill);
    const onLiveEvent = () => loadInbox(statusTab, modePill);
    window.addEventListener("voxa-auth-change", onAuthChange);
    window.addEventListener("voxa-live-event", onLiveEvent);
    window.addEventListener("focus", onLiveEvent);
    return () => {
      window.removeEventListener("voxa-auth-change", onAuthChange);
      window.removeEventListener("voxa-live-event", onLiveEvent);
      window.removeEventListener("focus", onLiveEvent);
    };
  }, [statusTab, modePill]);

  const handleReceiveRandomQuestion = async () => {
    setRollingRandom(true);
    try {
      const newQ = await voxaApi.receiveRandomQuestion();
      setStatusTab("pending");
      setModePill("all");
      setQuestions((prev) => [newQ, ...prev]);
      setReplyingToId(newQ.id);
      showToast("New random question delivered to your inbox");
    } catch {
      // ignore
    } finally {
      setRollingRandom(false);
    }
  };

  const handlePhotoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result || "");
        const ext = file.name.split(".").pop() || "png";
        const res = await voxaApi.uploadImageBase64(base64, ext);
        setPhotoUrl(res.image_url);
        showToast("Photo uploaded!");
      } catch {
        showToast("Could not upload photo");
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleSafetyFilter = async (level: VibeFilterLevel) => {
    if (!currentUser) return;
    const updated = await voxaApi.updateProfile({ vibe_filter_level: level });
    setCurrentUser(updated);
    showToast(`Safety filter set to ${level}`);
  };

  const handleDismissQuestion = async (q: QuestionInboxItem) => {
    try {
      await voxaApi.updateQuestionStatus(q.id, "hidden");
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
      if (replyingToId === q.id) setReplyingToId(null);
      showToast(
        lang === "ar"
          ? "تمت أرشفة السؤال بهدوء"
          : "Question archived from inbox"
      );
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("voxa-inbox-change"));
      }
    } catch {
      showToast("Could not archive question");
    }
  };

  const handleDeleteOrBlock = async (q: QuestionInboxItem) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        lang === "ar"
          ? "هل تريد حذف هذا السؤال وحظر المرسل؟"
          : "Delete this question and block the sender?"
      )
    ) {
      return;
    }
    await voxaApi.blockSender(q.id);
    showToast("Question deleted & sender blocked");
    loadInbox(statusTab, modePill);
  };

  const handlePublishAnswer = async (
    e: React.FormEvent,
    question: QuestionInboxItem
  ) => {
    e.preventDefault();
    if (!textReply.trim() && !voicePayload && !photoUrl.trim()) {
      showToast("Write an answer, upload a photo, or record a 15s voice note");
      return;
    }

    setPublishing(true);
    try {
      let uploadedAudioUrl: string | null = null;
      let audioDuration: number | null = null;

      if (voicePayload) {
        const up = await voxaApi.uploadAudioBase64(
          voicePayload.audioBase64,
          voicePayload.fileExt,
          voicePayload.durationSec
        );
        uploadedAudioUrl = up.audio_url;
        audioDuration = up.duration_sec;
      }

      const answerType: AnswerType =
        uploadedAudioUrl && textReply.trim()
          ? "hybrid"
          : uploadedAudioUrl
          ? "voice"
          : photoUrl.trim()
          ? "photo"
          : "text";

      const createdCard = await voxaApi.createAnswer({
        question_id: question.id,
        answer_type: answerType,
        text_body: textReply.trim() || null,
        photo_url: photoUrl.trim() || null,
        audio_url: uploadedAudioUrl,
        audio_duration_sec: audioDuration,
        waveform_peaks: voicePayload?.peaks,
        card_theme: replyCardTheme,
        is_secret: isSecretReply,
      });

      setTextReply("");
      setPhotoUrl("");
      setIsSecretReply(false);
      setVoicePayload(null);
      setReplyingToId(null);
      setPublishedStoryCard(createdCard);
      playVoxaSfx("coin");
      showToast(
        question.is_super_ask
          ? "VIP Super Ask answered (+45 Flame Coins earned)"
          : "Answer posted (+25 Flame Coins earned)"
      );
      await loadInbox(statusTab, modePill);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not post answer");
    } finally {
      setPublishing(false);
    }
  };

  const visibleQuestions = useMemo(() => {
    const qLower = inboxQuery.trim().toLowerCase();
    const filtered = questions.filter((q) => {
      if (!qLower) return true;
      return (
        q.body.toLowerCase().includes(qLower) ||
        (q.sender?.username || "").toLowerCase().includes(qLower) ||
        (q.sender?.display_name || "").toLowerCase().includes(qLower)
      );
    });
    if (sortOrder === "vip") {
      return [...filtered].sort(
        (a, b) =>
          Number(Boolean(b.is_super_ask)) - Number(Boolean(a.is_super_ask))
      );
    }
    return filtered;
  }, [questions, inboxQuery, sortOrder]);

  // Clean Unauthenticated Prompt (when user logs out)
  if (!loading && isUnauthenticated) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <Inbox className="mx-auto h-10 w-10 text-[#FF5A36]" />
        <h1 className="text-xl font-bold text-slate-900">
          {lang === "ar"
            ? "سجّل الدخول لفتح صندوق الوارد"
            : "Sign in to open your Inbox"}
        </h1>
        <p className="text-xs text-slate-500">
          {lang === "ar" ? (
            <>
              أنشئ رابطك الخاص{" "}
              <span className="font-semibold text-[#FF5A36]">
                que.fm/@username
              </span>{" "}
              وابدأ باستقبال الأسئلة المجهولة والردود الصوتية.
            </>
          ) : (
            <>
              Create your own{" "}
              <span className="font-semibold text-[#FF5A36]">
                que.fm/@username
              </span>{" "}
              link and start receiving anonymous questions and voice replies.
            </>
          )}
        </p>

        <div className="flex flex-col gap-2.5 pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#e94d2b]"
          >
            <LogIn className="h-4 w-4" />
            <span>
              {lang === "ar" ? "إنشاء حساب أو تسجيل الدخول" : "Sign up or Log in"}
            </span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toastMessage && (
        <div className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:right-6 z-50 flex items-center justify-center sm:justify-start gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF5A36]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hidden File Input for Real Device Photo Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoFileSelect}
        className="hidden"
      />

      {/* Top Bar: "Inbox" + Story Link Sticker Kit + Random Question + Streak & Coins */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-black text-slate-900">{t.inbox}</h1>
          <span
            title="Real-Time SSE Live Inbox Sync"
            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-700"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{lang === "ar" ? "مباشر" : "Live"}</span>
          </span>
          <button
            type="button"
            onClick={() => loadInbox(statusTab, modePill)}
            disabled={loading}
            title={lang === "ar" ? "تحديث صندوق الوارد" : "Refresh Inbox"}
            aria-label="Refresh Inbox"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:border-[#FF5A36] hover:text-[#FF5A36] disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowStickerModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF3B5C] to-[#FF5A36] px-3 py-1 text-xs font-extrabold text-white shadow-xs hover:brightness-105 transition"
          >
            <Share2 className="h-3 w-3" />
            <span>{t.shareToStory}</span>
          </button>
          {currentUser && (
            <button
              type="button"
              disabled={togglingPause}
              onClick={async () => {
                if (!currentUser) return;
                setTogglingPause(true);
                const nextAllow = currentUser.allow_anonymous === false;
                try {
                  const updated = await voxaApi.updateProfile({
                    allow_anonymous: nextAllow,
                  });
                  setCurrentUser(updated);
                  window.localStorage.setItem(
                    AUTH_USER_KEY,
                    JSON.stringify(updated)
                  );
                  window.dispatchEvent(new Event("voxa-auth-change"));
                  showToast(
                    nextAllow
                      ? lang === "ar"
                        ? "تم تفعيل استقبال الأسئلة المجهولة"
                        : "Anonymous questions resumed"
                      : lang === "ar"
                      ? "تم إيقاف الأسئلة المجهولة مؤقتاً"
                      : "Anonymous questions paused"
                  );
                } finally {
                  setTogglingPause(false);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                currentUser.allow_anonymous === false
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-white text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
              }`}
            >
              {currentUser.allow_anonymous === false ? (
                <>
                  <PlayCircle className="h-3 w-3" />
                  <span>{lang === "ar" ? "استئناف المجهول" : "Paused"}</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-3 w-3" />
                  <span>{lang === "ar" ? "إيقاف مؤقت" : "Pause Anon"}</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowInsightsModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>{lang === "ar" ? "الإحصائيات" : "Insights"}</span>
          </button>

          <button
            type="button"
            disabled={rollingRandom}
            onClick={handleReceiveRandomQuestion}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#e94d2b] transition"
          >
            <Dices className="h-3.5 w-3.5" />
            <span>{rollingRandom ? "..." : t.randomQ}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCoinsModal(true)}
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 transition"
          >
            <Flame className="h-3.5 w-3.5 text-[#FF5A36] fill-[#FF5A36]" />
            <span>
              {currentUser?.streak_days || 3}d •{" "}
              {currentUser?.coins_balance || 150}
            </span>
          </button>
        </div>
      </div>

      {/* Horizontal Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "all", label: t.all, icon: false },
            {
              id: "vip",
              label: lang === "ar" ? "أسئلة VIP المميزة" : "VIP Super Asks",
              icon: true,
            },
            { id: "friend", label: t.questionsTab, icon: false },
            { id: "shoutout", label: t.shoutoutsTab, icon: false },
            { id: "personal", label: t.personalTab, icon: false },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => {
              setStatusTab("pending");
              setModePill(pill.id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
              statusTab === "pending" && modePill === pill.id
                ? "bg-slate-950 text-white shadow-sm"
                : "bg-slate-200/70 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {pill.icon && <Crown className="h-3.5 w-3.5 text-amber-500" />}
            <span>{pill.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setStatusTab("blocked")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
            statusTab === "blocked"
              ? "bg-rose-600 text-white"
              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
          }`}
        >
          {t.filteredSpamTab}
        </button>
      </div>

      {/* Search + Sort Bar (Newest vs VIP First) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={inboxQuery}
            onChange={(e) => setInboxQuery(e.target.value)}
            placeholder={
              lang === "ar"
                ? "ابحث داخل صندوق الوارد..."
                : "Search incoming questions or @senders..."
            }
            className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-8 py-1.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
          />
          {inboxQuery && (
            <button
              type="button"
              onClick={() => setInboxQuery("")}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex self-start sm:self-auto items-center rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setSortOrder("newest")}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
              sortOrder === "newest"
                ? "bg-slate-900 text-white"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Clock className="h-3 w-3" />
            <span>{lang === "ar" ? "الأحدث" : "Newest"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSortOrder("vip")}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
              sortOrder === "vip"
                ? "bg-slate-900 text-white"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Crown className="h-3 w-3 text-amber-500" />
            <span>{lang === "ar" ? "VIP أولاً" : "VIP First"}</span>
          </button>
        </div>
      </div>

      {/* Green Status Strip from Image 1: "You have X new questions :)" */}
      {statusTab === "pending" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#A3C940] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm">
          <span>{t.newQuestionsBanner(visibleQuestions.length)}</span>
          {currentUser && (
            <select
              value={currentUser.vibe_filter_level}
              onChange={(e) =>
                handleToggleSafetyFilter(e.target.value as VibeFilterLevel)
              }
              aria-label="Safety filter"
              className="rounded-full bg-black/15 px-2.5 py-0.5 text-[11px] font-bold text-white focus:outline-none"
            >
              <option value="chill" className="text-slate-900">
                {lang === "ar" ? "الدرع: هادئ" : "Shield: Chill"}
              </option>
              <option value="balanced" className="text-slate-900">
                {lang === "ar" ? "الدرع: متوازن" : "Shield: Normal"}
              </option>
              <option value="strict" className="text-slate-900">
                {lang === "ar" ? "الدرع: صارم" : "Shield: Strict"}
              </option>
            </select>
          )}
        </div>
      )}

      {/* Clean White Divider List of Questions */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {lang === "ar" ? "جارٍ تحميل صندوق الوارد..." : "Loading your inbox..."}
          </div>
        ) : visibleQuestions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Inbox className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">
              {inboxQuery
                ? lang === "ar"
                  ? "لا توجد أسئلة مطابقة لبحثك"
                  : "No questions match your search"
                : lang === "ar"
                ? "لا توجد أسئلة في هذا القسم حالياً"
                : "No questions in this tab right now"}
            </p>
            {inboxQuery ? (
              <button
                type="button"
                onClick={() => setInboxQuery("")}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <span>{lang === "ar" ? "مسح البحث" : "Clear Search"}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => {
                      const url =
                        typeof window !== "undefined"
                          ? `${window.location.origin}/@${currentUser.username}`
                          : `https://quefm.space/@${currentUser.username}`;
                      navigator.clipboard?.writeText(url).catch(() => {});
                      showToast(
                        lang === "ar"
                          ? `تم نسخ رابطك: que.fm/@${currentUser.username}`
                          : `Copied link: que.fm/@${currentUser.username}`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#FF5A36]" />
                    <span>
                      {lang === "ar"
                        ? "نسخ رابطي لاستقبال الأسئلة"
                        : `Copy que.fm/@${currentUser.username}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReceiveRandomQuestion}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#e94d2b] transition"
                >
                  <Dices className="h-4 w-4" />
                  <span>
                    {lang === "ar"
                      ? "أرسل لي سؤالاً عشوائياً"
                      : "Give me a Random Question"}
                  </span>
                </button>
              </div>
            )}
          </div>
        ) : (
        <>
        {/* New Creator Welcome Checklist */}
        {currentUser && (currentUser.answered_count || 0) === 0 && (
          <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
            <h2 className="text-xs font-extrabold text-[#FF5A36]">
              {lang === "ar"
                ? "مرحباً بك في Que.fm! ابدأ في 3 خطوات:"
                : "Welcome to Que.fm! Get started in 3 steps:"}
            </h2>
            <ul className="space-y-1 text-xs font-semibold text-slate-700">
              <li>
                1.{" "}
                {lang === "ar"
                  ? "أضف نبذة وصورة شخصية من الإعدادات"
                  : "Add your bio & avatar in Settings"}
              </li>
              <li>
                2.{" "}
                {lang === "ar"
                  ? `شارك رابطك: quefm.space/@${currentUser.username}`
                  : `Share your link: quefm.space/@${currentUser.username}`}
              </li>
              <li>
                3.{" "}
                {lang === "ar"
                  ? "أجب على أول سؤال أو اسأل نفسك أدناه!"
                  : "Answer your first question or Ask Yourself below!"}
              </li>
            </ul>
          </div>
        )}

        {/* Ask Yourself Box */}
        {currentUser && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (selfQuestionBody.trim().length < 2) return;
              setSendingSelfQuestion(true);
              try {
                await voxaApi.submitQuestion({
                  recipient_username: currentUser.username,
                  body: selfQuestionBody.trim(),
                  is_anonymous: false,
                });
                setSelfQuestionBody("");
                playVoxaSfx("success");
                await loadInbox(statusTab, modePill);
              } finally {
                setSendingSelfQuestion(false);
              }
            }}
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              maxLength={300}
              value={selfQuestionBody}
              onChange={(e) => setSelfQuestionBody(e.target.value)}
              placeholder={
                lang === "ar"
                  ? "اسأل نفسك سؤالاً ليظهر في صندوقك..."
                  : "Ask yourself a question to answer on your profile..."
              }
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingSelfQuestion || selfQuestionBody.trim().length < 2}
              className="rounded-full bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 transition shrink-0"
            >
              {sendingSelfQuestion
                ? lang === "ar"
                  ? "جاري الإضافة..."
                  : "Adding..."
                : lang === "ar"
                ? "اسأل نفسك"
                : "Ask Yourself"}
            </button>
          </form>
        )}

        {/* Section Switcher: Clean Underline Tabs (Questions vs Thread Replies) */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-white rounded-t-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setInboxSectionTab("questions")}
            className={`inline-flex items-center justify-center gap-2 py-3 text-sm font-extrabold border-b-2 transition ${
              inboxSectionTab === "questions"
                ? "border-[#FF5A36] text-slate-900"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span className="text-base">📩</span>
            <span>{lang === "ar" ? "الأسئلة" : "Questions"}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
              {visibleQuestions.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInboxSectionTab("threads")}
            className={`inline-flex items-center justify-center gap-2 py-3 text-sm font-extrabold border-b-2 transition ${
              inboxSectionTab === "threads"
                ? "border-[#FF5A36] text-slate-900"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span className="text-base">💬</span>
            <span>{lang === "ar" ? "ردود المحادثات" : "Thread Replies"}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
              {threadReplies.length}
            </span>
            {threadReplies.filter((r) => r.is_approved === false).length > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {threadReplies.filter((r) => r.is_approved === false).length}{" "}
                {lang === "ar" ? "معلق" : "pending"}
              </span>
            )}
          </button>
        </div>

        {/* Thread Replies Section */}
        {inboxSectionTab === "threads" && threadReplies.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                {lang === "ar" ? "ردود المحادثات" : "Thread Replies"} (
                {threadReplies.length})
              </h2>
            </div>
            <div className="space-y-2.5">
              {threadReplies.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-bold text-slate-700">
                      {r.author_label}
                    </span>
                    <span>
                      {new Date(r.created_at).toLocaleString(
                        lang === "ar" ? "ar-EG" : "en-US",
                        {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        }
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-1">
                    {lang === "ar" ? "على سؤالك:" : "On:"} {r.question_body}
                  </p>
                  <p className="text-xs font-semibold text-slate-900 whitespace-pre-wrap break-words">
                    {r.body}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {r.is_approved === false && (
                      <button
                        type="button"
                        onClick={async () => {
                          await voxaApi.approveAnswerComment(r.answer_id, r.id);
                          setThreadReplies((prev) =>
                            prev.map((x) =>
                              x.id === r.id ? { ...x, is_approved: true } : x
                            )
                          );
                        }}
                        className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-200 transition"
                      >
                        {lang === "ar" ? "موافقة" : "Approve"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingToThreadId(
                          replyingToThreadId === r.id ? null : r.id
                        );
                        setInlineThreadReply("");
                      }}
                      className="rounded-full bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800 transition"
                    >
                      {lang === "ar" ? "رد سريع" : "Reply"}
                    </button>
                    <a
                      href={`/q/${r.answer_id}`}
                      className="rounded-full bg-[#FF5A36] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#e84e2c] transition"
                    >
                      {lang === "ar" ? "فتح المحادثة" : "Open Thread"}
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        await voxaApi.deleteAnswerComment(r.answer_id, r.id);
                        setThreadReplies((prev) =>
                          prev.filter((x) => x.id !== r.id)
                        );
                      }}
                      className="rounded-full bg-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-rose-100 hover:text-rose-700 transition"
                    >
                      {lang === "ar" ? "حذف" : "Delete"}
                    </button>
                  </div>
                  {replyingToThreadId === r.id && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!inlineThreadReply.trim()) return;
                        setSendingInlineReply(true);
                        try {
                          await voxaApi.addAnswerComment(
                            r.answer_id,
                            inlineThreadReply.trim(),
                            false
                          );
                          setInlineThreadReply("");
                          setReplyingToThreadId(null);
                          playVoxaSfx("success");
                        } finally {
                          setSendingInlineReply(false);
                        }
                      }}
                      className="flex items-center gap-2 pt-1.5"
                    >
                      <input
                        type="text"
                        value={inlineThreadReply}
                        onChange={(e) => setInlineThreadReply(e.target.value)}
                        placeholder={
                          lang === "ar"
                            ? "اكتب ردك هنا..."
                            : "Write your reply..."
                        }
                        className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#FF5A36] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={
                          sendingInlineReply || !inlineThreadReply.trim()
                        }
                        className="rounded-full bg-[#FF5A36] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50"
                      >
                        {sendingInlineReply
                          ? "..."
                          : lang === "ar"
                          ? "إرسال"
                          : "Send"}
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {inboxSectionTab === "questions" && visibleQuestions.length > 0 && (
          <div className="rounded-xl border border-orange-200/80 bg-orange-50/70 px-4 py-2 text-center text-xs font-extrabold text-[#FF5A36]">
            {lang === "ar"
              ? `لديك ${visibleQuestions.length} أسئلة جديدة بانتظار إجابتك ✨`
              : `You have ${visibleQuestions.length} new ${
                  visibleQuestions.length === 1 ? "question" : "questions"
                } waiting ✨`}
          </div>
        )}

        {inboxSectionTab === "questions" && visibleQuestions.map((q, idx) => {
            const isReplying = replyingToId === q.id;
            return (
              <div
                key={q.id}
                className={`p-4 sm:p-5 transition ${
                  q.is_super_ask
                    ? "border-l-4 border-l-amber-400 bg-gradient-to-r from-amber-50/50 via-white to-white"
                    : idx === 0 && statusTab === "pending"
                    ? "border-l-4 border-l-[#A3C940]"
                    : ""
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {q.is_anonymous ? (
                    <IncognitoAvatar size="md" />
                  ) : (
                    <img
                      src={
                        voxaApi.resolveMediaUrl(q.sender?.avatar_url) ||
                        `https://api.dicebear.com/9.x/glass/svg?seed=${q.sender?.username}`
                      }
                      alt={q.sender?.display_name || "Sender"}
                      className="h-10 w-10 rounded-full border border-slate-200 object-cover shrink-0"
                    />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        onClick={() =>
                          setReplyingToId(isReplying ? null : q.id)
                        }
                        className="cursor-pointer text-sm sm:text-base font-extrabold text-slate-900 leading-snug hover:text-[#FF5A36] transition"
                      >
                        {q.body}
                      </p>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDismissQuestion(q)}
                          title="Archive / Dismiss politely (without blocking sender)"
                          className="rounded-lg p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600 transition"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await voxaApi.reportAnswer(
                                q.id,
                                `Abusive incoming question: ${q.body.slice(0, 80)}`,
                                currentUser ? `@${currentUser.username}` : "user"
                              );
                              showToast(
                                lang === "ar"
                                  ? "تم إرسال البلاغ للإدارة"
                                  : "Reported to Admin moderation"
                              );
                            } catch {
                              showToast("Could not submit report");
                            }
                          }}
                          title={lang === "ar" ? "إبلاغ عن السؤال" : "Report Question to Admin"}
                          className="rounded-lg p-1 text-slate-300 hover:bg-amber-50 hover:text-amber-600 transition"
                        >
                          <Flag className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrBlock(q)}
                          title="Delete & Block Sender"
                          className="rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
                      <span>
                        {q.is_anonymous
                          ? lang === "ar"
                            ? "مجهول"
                            : "Anonymous"
                          : `@${q.sender?.username}`}
                      </span>
                      <span>•</span>
                      <span>
                        {new Date(q.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>

                      {q.is_super_ask && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-[#FF5A36] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                          <Crown className="h-3 w-3" />
                          <span>VIP Super Ask · +45 Coins</span>
                        </span>
                      )}

                      {q.question_mode === "shoutout" && (
                        <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-[#FF5A36]">
                          <Megaphone className="h-3 w-3" />
                          <span>Shoutout</span>
                        </span>
                      )}

                      {q.question_mode === "versus" && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-[#FF3B5C]">
                          <BarChart2 className="h-3 w-3" />
                          <span>Versus Poll</span>
                        </span>
                      )}

                      {/* Feature 2: Free Privacy-Safe Sender Hints Button */}
                      {q.is_anonymous && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedClueId(
                              expandedClueId === q.id ? null : q.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                        >
                          <Eye className="h-3 w-3 text-[#FF5A36]" />
                          <span>
                            {lang === "ar" ? "تلميح المرسل (مجاني)" : "Sender Hint (Free)"}
                          </span>
                        </button>
                      )}

                      {!isReplying && statusTab === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingToId(q.id);
                            setTextReply("");
                            setPhotoUrl("");
                            setVoicePayload(null);
                          }}
                          className="ml-auto inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-extrabold text-[#FF5A36] hover:bg-[#FF5A36] hover:text-white transition"
                        >
                          <MessageSquareReply className="h-3.5 w-3.5" />
                          <span>{lang === "ar" ? "أجب" : "Answer"}</span>
                        </button>
                      )}
                    </div>

                    {/* Expanded Privacy-Safe Sender Clues Panel */}
                    {expandedClueId === q.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-orange-200/80 bg-orange-50/50 p-2.5 text-[11px] font-semibold text-slate-700">
                        <span className="inline-flex items-center gap-1 text-[#FF5A36] font-bold mr-1">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Safe Vibe Clues:</span>
                        </span>
                        {(q.safe_clues && q.safe_clues.length > 0
                          ? q.safe_clues
                          : [
                              q.sender_hint || "Verified Mobile/Web",
                              "Vibe Shield: Safe",
                            ]
                        ).map((clue, ci) => (
                          <span
                            key={ci}
                            className="rounded-lg bg-white border border-orange-200/70 px-2 py-0.5 text-[11px] text-slate-700 shadow-2xs"
                          >
                            {clue}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Inline Answer Composer with Real Photo Upload + 15s Voice Recorder */}
                    {isReplying && (
                      <form
                        onSubmit={(e) => handlePublishAnswer(e, q)}
                        className="mt-4 space-y-3 rounded-2xl bg-slate-50 p-3.5 border border-slate-200"
                      >
                        <textarea
                          rows={3}
                          autoFocus
                          dir="auto"
                          value={textReply}
                          onChange={(e) => setTextReply(e.target.value)}
                          placeholder={
                            lang === "ar"
                              ? "اكتب إجابتك هنا..."
                              : "Write your answer..."
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                        />

                        {photoUrl && (
                          <div className="relative inline-block overflow-hidden rounded-xl border border-slate-200">
                            <img
                              src={voxaApi.resolveMediaUrl(photoUrl) || photoUrl}
                              alt="Preview"
                              className="h-28 w-auto object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => setPhotoUrl("")}
                              className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        <VoiceRecorderStudio
                          onVoiceReady={(payload) => setVoicePayload(payload)}
                        />

                        {voicePayload && (
                          <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                              <span>
                                {lang === "ar"
                                  ? "معاينة التسجيل الصوتي:"
                                  : "Preview your voice note:"}
                              </span>
                              <button
                                type="button"
                                onClick={() => setVoicePayload(null)}
                                className="text-[10px] font-bold text-rose-600 hover:underline"
                              >
                                {lang === "ar" ? "حذف" : "Remove"}
                              </button>
                            </div>
                            <audio
                              controls
                              src={`data:audio/${voicePayload.fileExt || "webm"};base64,${voicePayload.audioBase64}`}
                              className="w-full h-9"
                            />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setShowMoreAnswerOptions((v) => !v)}
                          className="text-[11px] font-bold text-slate-500 hover:text-[#FF5A36] transition"
                        >
                          {showMoreAnswerOptions
                            ? lang === "ar"
                              ? "إخفاء الخيارات الإضافية ▲"
                              : "Hide extra options ▲"
                            : lang === "ar"
                            ? "خيارات إضافية (الثيم / إجابة سرية) ▼"
                            : "More options (Theme & Secret Answer) ▼"}
                        </button>

                        {showMoreAnswerOptions && (
                          <div className="space-y-2">
                        {/* Story Card Theme Swatch Selector */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                            <Palette className="h-3.5 w-3.5 text-[#FF5A36]" />
                            <span>
                              {lang === "ar" ? "ثيم البطاقة:" : "Card Theme:"}
                            </span>
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {REPLY_CARD_THEMES.map((th) => (
                              <button
                                key={th.id}
                                type="button"
                                onClick={() => setReplyCardTheme(th.id)}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                                  replyCardTheme === th.id
                                    ? "border-slate-900 bg-slate-900 text-white"
                                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
                                }`}
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: th.swatch }}
                                />
                                <span>{th.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Feature 1: Mark as Secret Answer Checkbox */}
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 select-none">
                          <input
                            type="checkbox"
                            checked={isSecretReply}
                            onChange={(e) => setIsSecretReply(e.target.checked)}
                            className="h-3.5 w-3.5 rounded accent-[#FF5A36]"
                          />
                          <EyeOff className="h-3.5 w-3.5 text-[#FF5A36] shrink-0" />
                          <span>
                            {lang === "ar"
                              ? "إجابة سرية (يفتحها الأصدقاء بـ 50 عملة وتربح +25)"
                              : "Secret Answer (Friends unlock for 50 Coins · you earn +25)"}
                          </span>
                        </label>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            disabled={uploadingPhoto}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                          >
                            <ImageIcon className="h-3.5 w-3.5 text-[#FF5A36]" />
                            <span>
                              {uploadingPhoto
                                ? lang === "ar"
                                  ? "جارٍ الرفع..."
                                  : "Uploading..."
                                : photoUrl
                                ? lang === "ar"
                                  ? "تغيير الصورة"
                                  : "Change Photo"
                                : lang === "ar"
                                ? "رفع صورة"
                                : "Upload Photo"}
                            </span>
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReplyingToId(null)}
                              className="rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-200"
                            >
                              {lang === "ar" ? "إلغاء" : "Cancel"}
                            </button>
                            <button
                              type="submit"
                              disabled={publishing}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] disabled:opacity-50 transition"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {publishing
                                  ? lang === "ar"
                                    ? "جارٍ النشر..."
                                    : "Posting..."
                                  : lang === "ar"
                                  ? "نشر الإجابة"
                                  : "Post Answer"}
                              </span>
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </>
        )}
      </div>

      {/* Flame Coins Modal */}
      {showCoinsModal && (
        <div
          onClick={() => setShowCoinsModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center text-slate-900 shadow-2xl animate-voxa-pop"
          >
            <button
              type="button"
              onClick={() => setShowCoinsModal(false)}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#FF3B5C] to-[#FF7A36] text-white shadow-lg">
              <Flame className="h-7 w-7 fill-white" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">
              You have {currentUser?.coins_balance || 150} Flame Coins
            </h3>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Earn +25 coins every time you answer a question, and spend coins
              to boost your profile or unlock Secret Answers.
            </p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await voxaApi.claimDailyFlameReward();
                    playVoxaSfx("coin");
                    const me = await voxaApi.getMe();
                    setCurrentUser(me);
                    showToast(res.message);
                  } catch (err: unknown) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Could not claim daily reward"
                    );
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Claim Daily Streak Bonus (+15–50 Coins)</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const updated = await voxaApi.boostProfileWithCoins();
                    setCurrentUser(updated);
                    setShowCoinsModal(false);
                    showToast(
                      `Profile boosted to #1 on the Wall (${updated.coins_balance} Coins left)`
                    );
                  } catch (err: unknown) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Need 50 Flame Coins to boost"
                    );
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl border border-orange-200 bg-orange-50 py-2.5 text-xs font-bold text-[#FF5A36] hover:bg-orange-100 transition"
              >
                <Zap className="h-3.5 w-3.5 fill-[#FF5A36]" />
                <span>Spend 50 Coins · Boost Profile to #1 on Wall</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCoinsModal(false)}
              className="mt-4 w-full rounded-full bg-gradient-to-r from-[#FF3B5C] to-[#FF7A36] py-3 text-sm font-extrabold text-white shadow-lg"
            >
              Got it!
            </button>
          </div>
        </div>
      )}

      <StoryCardModal
        card={publishedStoryCard}
        onClose={() => setPublishedStoryCard(null)}
      />

      <StoryLinkStickerModal
        isOpen={showStickerModal}
        onClose={() => setShowStickerModal(false)}
        user={currentUser}
      />

      <CreatorInsightsModal
        isOpen={showInsightsModal}
        onClose={() => setShowInsightsModal(false)}
        username={currentUser?.username}
      />
    </div>
  );
}
