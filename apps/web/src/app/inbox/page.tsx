"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AnswerType,
  QACardItem,
  QuestionInboxItem,
  QuestionStatus,
  UserPublicProfile,
  VibeFilterLevel,
} from "@voxa/shared";
import {
  BarChart3,
  CheckCircle2,
  Crown,
  Dices,
  Eye,
  Flame,
  Gift,
  Image as ImageIcon,
  Inbox,
  LogIn,
  MessageSquareReply,
  Send,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import {
  AUTH_USER_KEY,
  getStoredToken,
  setStoredAuth,
  voxaApi,
} from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { VoiceRecorderStudio } from "@/components/VoiceRecorderStudio";
import { StoryCardModal } from "@/components/StoryCardModal";
import { StoryLinkStickerModal } from "@/components/StoryLinkStickerModal";
import { CreatorInsightsModal } from "@/components/CreatorInsightsModal";
import { IncognitoAvatar } from "@/components/IncognitoAvatar";

export default function CreatorInboxPage() {
  const { t } = useVoxaLang();
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [statusTab, setStatusTab] = useState<QuestionStatus>("pending");
  const [modePill, setModePill] = useState<
    "all" | "vip" | "friend" | "shoutout" | "personal"
  >("all");
  const [questions, setQuestions] = useState<QuestionInboxItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [textReply, setTextReply] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [isSecretReply, setIsSecretReply] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(me));
      }

      const items = await voxaApi.getInbox(filter, mode);
      setQuestions(items);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("voxa-inbox-change"));
      }
    } catch {
      setIsUnauthenticated(true);
      setCurrentUser(null);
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
    return () => {
      window.removeEventListener("voxa-auth-change", onAuthChange);
      window.removeEventListener("voxa-live-event", onLiveEvent);
    };
  }, [statusTab, modePill]);

  const handleQuickDemoLogin = async (username: string) => {
    const res = await voxaApi.login(username, "voxa2026");
    setStoredAuth(res.access_token, res.user);
    setCurrentUser(res.user);
    setIsUnauthenticated(false);
    setReplyingToId(null);
    showToast(`Signed in as @${res.user.username}`);
  };

  const handleReceiveRandomQuestion = async () => {
    setRollingRandom(true);
    try {
      const newQ = await voxaApi.receiveRandomQuestion();
      setStatusTab("pending");
      setModePill("all");
      setQuestions((prev) => [newQ, ...prev]);
      setReplyingToId(newQ.id);
      showToast("🎲 New random question delivered to your inbox!");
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

  const handleDeleteOrBlock = async (q: QuestionInboxItem) => {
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
        card_theme: "sunset-glow",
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
          ? "👑 VIP Super Ask answered! (+45 🔥 Coins earned!)"
          : "Answer posted! (+25 🔥 Coins earned)"
      );
      await loadInbox(statusTab, modePill);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not post answer");
    } finally {
      setPublishing(false);
    }
  };

  // Clean Unauthenticated Prompt (when user logs out)
  if (!loading && isUnauthenticated) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <Inbox className="mx-auto h-10 w-10 text-[#FF5A36]" />
        <h1 className="text-xl font-black text-slate-900">
          Sign in to open your Inbox
        </h1>
        <p className="text-xs text-slate-500">
          Create your own <span className="font-bold text-[#FF5A36]">voxa.fm/@username</span> link with 3 instant starter questions, or try a demo creator below.
        </p>

        <div className="flex flex-col gap-2.5 pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b]"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign up or Log in</span>
          </Link>

          <div className="pt-3 border-t border-slate-100">
            <span className="block text-[11px] font-bold text-slate-400 mb-2">
              Quick Demo Creator Login:
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["layla", "zaid", "noor"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => handleQuickDemoLogin(u)}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36]"
                >
                  @{u}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toastMessage && (
        <div className="fixed bottom-20 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" />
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
            <span>Live</span>
          </span>
          <button
            type="button"
            onClick={() => setShowStickerModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF3B5C] to-[#FF5A36] px-3 py-1 text-xs font-extrabold text-white shadow-xs hover:brightness-105 transition"
          >
            <Share2 className="h-3 w-3" />
            <span>{t.shareToStory}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowInsightsModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>📊 Insights</span>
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

      {/* Horizontal Filter Pills (Image 6) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "all", label: t.all },
            { id: "vip", label: "👑 VIP Super Asks" },
            { id: "friend", label: t.questionsTab },
            { id: "shoutout", label: t.shoutoutsTab },
            { id: "personal", label: t.personalTab },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => {
              setStatusTab("pending");
              setModePill(pill.id);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
              statusTab === "pending" && modePill === pill.id
                ? "bg-slate-950 text-white shadow-sm"
                : "bg-slate-200/70 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {pill.label}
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

      {/* Green Status Strip from Image 1: "You have X new questions :)" */}
      {statusTab === "pending" && (
        <div className="flex items-center justify-between rounded-xl bg-[#A3C940] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm">
          <span>{t.newQuestionsBanner(questions.length)}</span>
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
                Shield: Chill
              </option>
              <option value="balanced" className="text-slate-900">
                Shield: Normal
              </option>
              <option value="strict" className="text-slate-900">
                Shield: Strict
              </option>
            </select>
          )}
        </div>
      )}

      {/* Clean White Divider List of Questions (Image 1) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Loading your inbox...
          </div>
        ) : questions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Inbox className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-sm font-extrabold text-slate-700">
              No questions in this tab right now
            </p>
            <button
              type="button"
              onClick={handleReceiveRandomQuestion}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white shadow-xs"
            >
              <Dices className="h-4 w-4" />
              <span>Give me a Random Question</span>
            </button>
          </div>
        ) : (
          questions.map((q, idx) => {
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

                      <button
                        type="button"
                        onClick={() => handleDeleteOrBlock(q)}
                        title="Delete & Block Sender"
                        className="text-slate-300 hover:text-rose-500 p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
                      <span>
                        {q.is_anonymous
                          ? "Anonymous"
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
                        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-[#FF5A36] px-2.5 py-0.5 text-[10px] font-black text-white shadow-2xs">
                          <Crown className="h-3 w-3" />
                          <span>👑 VIP Super Ask (+45 🔥 on reply)</span>
                        </span>
                      )}

                      {q.question_mode === "shoutout" && (
                        <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF5A36]">
                          👋 Shoutout
                        </span>
                      )}

                      {q.question_mode === "versus" && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF3B5C]">
                          ❤️❤️ Versus Poll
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
                          <span>Sender Hint (Free)</span>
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
                          <span>Answer</span>
                        </button>
                      )}
                    </div>

                    {/* Expanded Privacy-Safe Sender Clues Panel */}
                    {expandedClueId === q.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-orange-200/80 bg-orange-50/50 p-2.5 text-[11px] font-bold text-slate-700">
                        <span className="text-[#FF5A36] font-extrabold mr-1">
                          🕵️ Safe Vibe Clues:
                        </span>
                        {(q.safe_clues && q.safe_clues.length > 0
                          ? q.safe_clues
                          : [
                              `📍 ${q.sender_hint || "Verified Mobile/Web"}`,
                              "🛡️ Vibe Shield: SAFE",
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
                          value={textReply}
                          onChange={(e) => setTextReply(e.target.value)}
                          placeholder="Write your answer..."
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

                        {/* Feature 1: Mark as Secret Answer Checkbox (Unlock for 50 🔥 Coins) */}
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-bold text-amber-900 select-none">
                          <input
                            type="checkbox"
                            checked={isSecretReply}
                            onChange={(e) => setIsSecretReply(e.target.checked)}
                            className="h-3.5 w-3.5 rounded accent-[#FF5A36]"
                          />
                          <span>
                            🙈 Secret Answer (Friends unlock for 50 🔥 Coins &
                            you earn +25 🔥)
                          </span>
                        </label>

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
                                ? "Uploading..."
                                : photoUrl
                                ? "Change Photo"
                                : "Upload Photo"}
                            </span>
                          </button>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReplyingToId(null)}
                              className="rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-200"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={publishing}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] disabled:opacity-50 transition"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {publishing ? "Posting..." : "Post Answer"}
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
          })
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
            className="relative w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-center text-white shadow-2xl animate-voxa-pop"
          >
            <button
              type="button"
              onClick={() => setShowCoinsModal(false)}
              className="absolute right-4 top-4 rounded-full bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#FF3B5C] to-[#FF7A36] text-2xl shadow-lg">
              🔥
            </div>

            <h3 className="text-lg font-black">
              You have {currentUser?.coins_balance || 150} Flame Coins!
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              Earn +25 🔥 coins every time you answer a question, and spend
              coins to boost your profile or unlock friends&apos; 🙈 Secret
              Answers!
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
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl border border-amber-400/50 bg-amber-500/20 py-2.5 text-xs font-extrabold text-amber-300 hover:bg-amber-500/30 transition"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>🎁 Claim Daily Flame Streak Bonus (+15–50 🔥)</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const updated = await voxaApi.boostProfileWithCoins();
                    setCurrentUser(updated);
                    setShowCoinsModal(false);
                    showToast(
                      `⚡ Profile Boosted to #1 on the Wall! (${updated.coins_balance} 🔥 left)`
                    );
                  } catch (err: unknown) {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : "Need 50 🔥 Coins to boost"
                    );
                  }
                }}
                className="w-full rounded-2xl border border-orange-400/50 bg-white/10 py-2.5 text-xs font-extrabold text-orange-300 hover:bg-white/15 transition"
              >
                ⚡ Spend 50 🔥 — Boost My Profile to #1 on Wall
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
