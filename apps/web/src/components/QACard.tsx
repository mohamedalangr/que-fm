"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnswerCommentItem, QACardItem } from "@voxa/shared";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  EyeOff,
  Flag,
  Heart,
  Link2,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pin,
  Repeat2,
  Send,
  Share2,
  Trash2,
} from "lucide-react";
import { VoiceWaveformPlayer } from "./VoiceWaveformPlayer";
import { IncognitoAvatar } from "./IncognitoAvatar";
import { VerifiedBadge } from "./QueBadges";
import { UserAvatar } from "./UserAvatar";
import { AUTH_USER_KEY, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";

interface QACardProps {
  item: QACardItem;
  onOpenStoryModal?: (item: QACardItem) => void;
  onPinChange?: () => void;
  onTopicSelect?: (topic: string) => void;
  defaultOpenThread?: boolean;
}

export function QACard({
  item,
  onOpenStoryModal,
  onPinChange,
  onTopicSelect,
  defaultOpenThread = false,
}: QACardProps) {
  const { lang, t } = useVoxaLang();
  const [likes, setLikes] = useState(item.likes_count);
  const [hasLiked, setHasLiked] = useState(item.user_reaction === "heart");
  const [isPinned, setIsPinned] = useState<boolean>(Boolean(item.is_pinned));
  const [isBookmarked, setIsBookmarked] = useState<boolean>(
    Boolean(item.is_bookmarked)
  );
  const [reactions, setReactions] = useState<Record<string, number>>(
    item.reactions || { heart: item.likes_count, laugh: 0, fire: 0, wow: 0 }
  );
  const [activeReaction, setActiveReaction] = useState<string | null>(
    item.user_reaction ?? null
  );
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);
  const [isDeleted, setIsDeleted] = useState(false);
  const [reported, setReported] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Feature 1: Secret Answer Blur & 50 🔥 Flame Coin Unlock State (Reference Image 6)
  const [secretUnlocked, setSecretUnlocked] = useState<boolean>(
    !Boolean(item.is_secret)
  );
  const [unlockingSecret, setUnlockingSecret] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Interactive Versus Poll Voting State
  const hasVersusPoll = Boolean(item.poll_option_a && item.poll_option_b);
  const [votesA, setVotesA] = useState<number>(item.poll_votes_a || 0);
  const [votesB, setVotesB] = useState<number>(item.poll_votes_b || 0);
  const [votedChoice, setVotedChoice] = useState<"a" | "b" | null>(null);

  // Anonymous Back-and-Forth Chat Thread (Image 5)
  const [comments, setComments] = useState<AnswerCommentItem[]>(
    item.comments || []
  );
  const [showThread, setShowThread] = useState(Boolean(defaultOpenThread));
  const [replyText, setReplyText] = useState("");
  const [replyAnon, setReplyAnon] = useState(true);
  const [viewerUsername, setViewerUsername] = useState<string | null>(null);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewer = () => {
      try {
        const raw = window.localStorage.getItem(AUTH_USER_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { username?: string };
          if (parsed.username) {
            setViewerUsername(parsed.username);
            if (parsed.username === item.author.username) {
              setReplyAnon(false);
            }
            return;
          }
        }
        setViewerUsername(null);
      } catch {
        // ignore
      }
    };
    syncViewer();
    window.addEventListener("storage", syncViewer);
    return () => window.removeEventListener("storage", syncViewer);
  }, [item.author.username, showThread]);
  const [sendingComment, setSendingComment] = useState(false);
  const [showTipBox, setShowTipBox] = useState(false);
  const [tipAmount, setTipAmount] = useState("10");
  const [tipSending, setTipSending] = useState(false);
  const [tipFeedback, setTipFeedback] = useState<string | null>(null);
  const threadEndRef = React.useRef<HTMLDivElement | null>(null);
  const [commentReactions, setCommentReactions] = useState<Record<string, Record<string, number>>>({});
  const [userCommentReactions, setUserCommentReactions] = useState<Record<string, string | null>>({});

  React.useEffect(() => {
    if (showThread) {
      setTimeout(() => {
        threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    }
  }, [showThread, comments.length]);

  const toggleCommentReaction = (commentId: string, emoji: string) => {
    setUserCommentReactions((prev) => {
      const current = prev[commentId] || null;
      const isOff = current === emoji;
      setCommentReactions((counts) => {
        const curCounts = { ...(counts[commentId] || {}) };
        if (current) curCounts[current] = Math.max(0, (curCounts[current] || 0) - 1);
        if (!isOff) curCounts[emoji] = (curCounts[emoji] || 0) + 1;
        return { ...counts, [commentId]: curCounts };
      });
      return { ...prev, [commentId]: isOff ? null : emoji };
    });
  };

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(`que_reaction_${item.answer_id}`);
    if (saved === "heart" || saved === "laugh" || saved === "fire" || saved === "wow") {
      setActiveReaction(saved);
      setHasLiked(saved === "heart");
    }
  }, [item.answer_id]);

  const handleSendTip = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(tipAmount, 10);
    if (!amt || amt < 1) return;
    setTipSending(true);
    setTipFeedback(null);
    try {
      const res = await voxaApi.tipAnswer(item.answer_id, amt);
      playVoxaSfx("success");
      setTipFeedback(
        lang === "ar"
          ? `تم إرسال ${res.amount} عملة! المتبقي: ${res.remaining_coins}`
          : `Sent ${res.amount} coins! Balance: ${res.remaining_coins}`
      );
      setTimeout(() => {
        setShowTipBox(false);
        setTipFeedback(null);
      }, 1800);
    } catch (err: unknown) {
      setTipFeedback(err instanceof Error ? err.message : "Could not send coins");
    } finally {
      setTipSending(false);
    }
  };
  const [pendingCommentNotice, setPendingCommentNotice] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!editingCommentBody.trim()) return;
    setSavingCommentEdit(true);
    try {
      const updated = await voxaApi.updateAnswerComment(
        item.answer_id,
        commentId,
        editingCommentBody.trim()
      );
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, body: updated.body } : c))
      );
      setEditingCommentId(null);
      setEditingCommentBody("");
    } catch {
      // ignore
    } finally {
      setSavingCommentEdit(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await voxaApi.deleteAnswerComment(item.answer_id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      // ignore
    }
  };

  const triggerBurst = (emojiChar: string) => {
    playVoxaSfx("pop");
    setBurstEmoji(emojiChar);
    setTimeout(() => setBurstEmoji(null), 750);
  };

  const [showReactors, setShowReactors] = useState(false);
  const [reactorsLoading, setReactorsLoading] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [copiedCardLink, setCopiedCardLink] = useState(false);
  const [quoteText, setQuoteText] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [quoteDone, setQuoteDone] = useState(false);

  const handlePublishQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteText.trim()) return;
    setQuoting(true);
    try {
      const quotedPrompt = `Quoting @${item.author.username}: "${(
        item.text_body || item.question_body
      ).slice(0, 140)}"`;
      await voxaApi.answerDirectPrompt({
        prompt_body: quotedPrompt,
        prompt_tag: "quote",
        text_body: quoteText.trim(),
      });
      setQuoteDone(true);
      setQuoteText("");
      playVoxaSfx("pop");
      setTimeout(() => {
        setQuoteOpen(false);
        setQuoteDone(false);
      }, 900);
    } catch {
      // ignore
    } finally {
      setQuoting(false);
    }
  };
  const [reactors, setReactors] = useState<
    Array<{
      user_id: string;
      username: string;
      display_name: string;
      avatar_url?: string | null;
      is_verified?: boolean;
      reaction: string;
    }>
  >([]);

  const handleOpenReactors = async () => {
    setShowReactors(true);
    setReactorsLoading(true);
    try {
      const list = await voxaApi.getAnswerReactors(item.answer_id);
      setReactors(list);
    } catch {
      setReactors([]);
    } finally {
      setReactorsLoading(false);
    }
  };

  const handleLike = async () => {
    await handleEmojiReact("heart");
  };

  const handleEmojiReact = async (reactionKey: "heart" | "laugh" | "fire" | "wow") => {
    const emojiMap = { heart: "❤️", laugh: "😂", fire: "🔥", wow: "😮" };
    const prevReaction = activeReaction;
    const isTogglingOff = prevReaction === reactionKey;

    if (!isTogglingOff) {
      triggerBurst(emojiMap[reactionKey]);
    }

    const nextReaction = isTogglingOff ? null : reactionKey;
    setActiveReaction(nextReaction);
    setHasLiked(!isTogglingOff && reactionKey === "heart");
    if (typeof window !== "undefined") {
      if (nextReaction) {
        window.localStorage.setItem(`que_reaction_${item.answer_id}`, nextReaction);
      } else {
        window.localStorage.removeItem(`que_reaction_${item.answer_id}`);
      }
    }
    setReactions((prev) => {
      const next = { ...prev };
      if (prevReaction) {
        next[prevReaction] = Math.max(0, (next[prevReaction] || 0) - 1);
      }
      if (!isTogglingOff) {
        next[reactionKey] = (next[reactionKey] || 0) + 1;
      }
      return next;
    });
    setLikes((prev) => {
      if (isTogglingOff) return Math.max(0, prev - 1);
      if (prevReaction) return prev;
      return prev + 1;
    });

    try {
      const res = await voxaApi.reactToAnswer(item.answer_id, reactionKey);
      setLikes(res.likes_count);
      if (res.reactions) setReactions(res.reactions);
      if (res.user_reaction !== undefined && res.user_reaction !== null) {
        const serverRx = res.user_reaction as "heart" | "laugh" | "fire" | "wow";
        setActiveReaction(serverRx);
        setHasLiked(serverRx === "heart");
      }
    } catch {
      // keep optimistic state
    }
  };

  const handleTogglePin = async () => {
    const next = !isPinned;
    setIsPinned(next);
    try {
      const res = await voxaApi.togglePinAnswer(item.answer_id);
      setIsPinned(res.is_pinned);
      if (onPinChange) onPinChange();
    } catch {
      // ignore
    }
  };

  const handleToggleBookmark = async () => {
    const next = !isBookmarked;
    setIsBookmarked(next);
    playVoxaSfx("pop");
    try {
      const res = await voxaApi.toggleBookmark(item.answer_id);
      setIsBookmarked(res.bookmarked);
    } catch {
      // keep optimistic state if unauthenticated
    }
  };

  const handleVotePoll = async (choice: "a" | "b") => {
    if (votedChoice) return;
    setVotedChoice(choice);
    if (choice === "a") setVotesA((v) => v + 1);
    else setVotesB((v) => v + 1);

    try {
      const res = await voxaApi.votePoll(item.answer_id, choice);
      setVotesA(res.poll_votes_a);
      setVotesB(res.poll_votes_b);
    } catch {
      // keep optimistic vote
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSendingComment(true);
    setPendingCommentNotice(false);
    try {
      const created = await voxaApi.addAnswerComment(
        item.answer_id,
        replyText.trim(),
        replyAnon
      );
      if (created.is_approved === false && !isAuthor) {
        setPendingCommentNotice(true);
      } else {
        setComments((prev) => [
          ...prev.map((c) => (isAuthor ? { ...c, is_approved: true } : c)),
          created,
        ]);
      }
      setReplyText("");
      setShowThread(true);
    } catch {
      // ignore
    } finally {
      setSendingComment(false);
    }
  };

  const handleApproveComment = async (commentId: string) => {
    try {
      await voxaApi.approveAnswerComment(item.answer_id, commentId);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, is_approved: true } : c))
      );
    } catch {
      // ignore
    }
  };

  const handleDeleteAnswer = async () => {
    try {
      await voxaApi.deleteAnswer(item.answer_id);
      setIsDeleted(true);
    } catch {
      // ignore
    }
  };

  let isAuthor = false;
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AUTH_USER_KEY);
      if (raw && JSON.parse(raw).username === item.author.username) {
        isAuthor = true;
      }
    } catch {
      // ignore
    }
  }

  if (isDeleted) return null;

  const totalVotes = Math.max(1, votesA + votesB);
  const pctA = Math.round((votesA / totalVotes) * 100);
  const pctB = 100 - pctA;

  return (
    <article
      className={`relative min-w-0 overflow-hidden animate-voxa-fade-up voxa-card-hover rounded-2xl border bg-white p-3.5 sm:p-5 shadow-sm ${
        isPinned
          ? "border-[#FF5A36] ring-1 ring-[#FF5A36]/20"
          : "border-slate-200"
      }`}
    >
      {/* Floating Emoji Burst Micro-Animation */}
      {burstEmoji && (
        <span className="pointer-events-none absolute bottom-12 left-8 z-30 text-2xl animate-voxa-float-emoji">
          {burstEmoji}
        </span>
      )}

      {/* Feature 3: Pinned Answer Banner */}
      {isPinned && (
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-0.5 text-[11px] font-black text-[#FF5A36]">
          <span>{t.pinnedAnswer}</span>
        </div>
      )}

      {/* Top Question Header */}
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex items-start gap-2.5">
          {item.question_is_anonymous ? (
            <IncognitoAvatar size="sm" />
          ) : (
            <img
              src={
                voxaApi.resolveMediaUrl(item.question_sender?.avatar_url) ||
                `https://api.dicebear.com/9.x/glass/svg?seed=${item.question_sender?.username}`
              }
              alt="Asker"
              className="h-7 w-7 rounded-full border border-slate-200 object-cover"
            />
          )}
          <div className="min-w-0 flex-1 rounded-2xl border border-orange-100 bg-orange-50/70 px-3.5 py-2.5">
            <p className="mb-1 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FF5A36]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A36]" />
              <span>{lang === "ar" ? "سؤال" : "QUESTION"}</span>
            </p>
            <Link
              href={`/q/${item.answer_id}`}
              className="block hover:opacity-85 transition"
            >
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug break-words">
                {item.question_body}
              </h3>
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-400 mt-0.5">
              <span>
                {item.question_is_anonymous
                  ? "Anonymous"
                  : `@${item.question_sender?.username}`}
              </span>
              {!item.question_is_anonymous && item.question_sender?.username && (
                <Link
                  href={`/u/${item.question_sender.username}`}
                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-orange-50 hover:text-[#FF5A36] transition"
                >
                  {lang === "ar" ? "اسأله أيضاً ←" : "Ask back →"}
                </Link>
              )}
              {item.is_super_ask && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                  <Crown className="h-3 w-3" />
                  <span>VIP Super Ask</span>
                </span>
              )}
              {item.question_mode === "shoutout" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#FF5A36]">
                  <Megaphone className="h-3 w-3" />
                  <span>Shoutout</span>
                </span>
              )}
              {(item.question_mode === "versus" || hasVersusPoll) && (
                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-[#FF3B5C]">
                  ❤️❤️ Versus Poll
                </span>
              )}
              {item.question_prompt_tag && (
                <button
                  type="button"
                  onClick={() =>
                    onTopicSelect && onTopicSelect(item.question_prompt_tag!)
                  }
                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-600 hover:bg-orange-50 hover:text-[#FF5A36] transition"
                >
                  #{item.question_prompt_tag}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive 2-Option Versus Poll Voting Bars */}
      {hasVersusPoll && (
        <div className="my-3.5 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
            <span>Tap an option to vote</span>
            <span>{totalVotes} votes</span>
          </div>

          <button
            type="button"
            onClick={() => handleVotePoll("a")}
            className={`relative w-full overflow-hidden rounded-xl border p-3 text-left transition ${
              votedChoice === "a"
                ? "border-[#FF5A36] bg-orange-50/40"
                : "border-slate-200 bg-white hover:border-[#FF5A36]"
            }`}
          >
            <div
              className="absolute inset-y-0 start-0 bg-gradient-to-r from-[#FF5A36]/20 to-[#FF5A36]/10 transition-all duration-500"
              style={{ width: `${pctA}%` }}
            />
            <div className="relative z-10 flex items-center justify-between text-xs font-extrabold text-slate-900">
              <span className="inline-flex items-center gap-1.5">
                {votedChoice === "a" && (
                  <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" />
                )}
                <span>{item.poll_option_a}</span>
              </span>
              <span className="font-mono text-[#FF5A36]">{pctA}%</span>
            </div>
          </button>

          <div className="flex items-center justify-center -my-1">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-[10px] font-black text-slate-700 shadow-2xs">
              VS
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleVotePoll("b")}
            className={`relative w-full overflow-hidden rounded-xl border p-3 text-left transition ${
              votedChoice === "b"
                ? "border-sky-500 bg-sky-50/40"
                : "border-slate-200 bg-white hover:border-sky-500"
            }`}
          >
            <div
              className="absolute inset-y-0 start-0 bg-gradient-to-r from-sky-500/20 to-sky-500/10 transition-all duration-500"
              style={{ width: `${pctB}%` }}
            />
            <div className="relative z-10 flex items-center justify-between text-xs font-extrabold text-slate-900">
              <span className="inline-flex items-center gap-1.5">
                {votedChoice === "b" && (
                  <CheckCircle2 className="h-4 w-4 text-sky-600" />
                )}
                <span>{item.poll_option_b}</span>
              </span>
              <span className="font-mono text-sky-600">{pctB}%</span>
            </div>
          </button>
        </div>
      )}

      {/* Creator Author Row */}
      <div className="flex items-center gap-2.5 my-3">
        <Link href={`/u/${item.author.username}`}>
          <UserAvatar
            src={item.author.avatar_url}
            username={item.author.username}
            alt={item.author.display_name}
            className="h-8 w-8 rounded-full border border-slate-200 bg-slate-100 object-cover"
          />
        </Link>
        <div className="leading-tight">
          <Link
            href={`/u/${item.author.username}`}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 hover:text-[#FF5A36]"
          >
            <span>{item.author.display_name}</span>
            {item.author.is_verified && <VerifiedBadge size="sm" />}
          </Link>
          <div className="text-[11px] text-slate-400">
            {new Date(item.answered_at).toLocaleString(
              lang === "ar" ? "ar-EG" : "en-US",
              {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              }
            )}
          </div>
        </div>
      </div>

      {/* Creator Answer Body: Text, Photo, or 15s Voice Note (or Secret Answer Unlock Gate!) */}
      {!secretUnlocked ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F172A] px-5 py-7 text-center text-white shadow-md">
          <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-[#FF5A36]/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="relative space-y-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-200">
              🔒 {lang === "ar" ? "إجابة سرية" : "SECRET"}
            </span>
            <div className="mx-auto text-3xl">🙈</div>
            <button
              type="button"
              disabled={unlockingSecret}
              onClick={async () => {
                setUnlockingSecret(true);
                setUnlockError(null);
                try {
                  await voxaApi.unlockSecretAnswer(item.answer_id);
                  setSecretUnlocked(true);
                  if (typeof window !== "undefined") {
                    window.dispatchEvent(new Event("voxa-inbox-change"));
                  }
                } catch (err: unknown) {
                  setUnlockError(
                    err instanceof Error
                      ? err.message
                      : "Need 50 🔥 Coins to unlock"
                  );
                } finally {
                  setUnlockingSecret(false);
                }
              }}
              className="mx-auto inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/15 px-5 py-2.5 text-xs font-extrabold text-white backdrop-blur-md shadow-lg hover:bg-[#FF5A36] hover:border-[#FF5A36] transition disabled:opacity-60"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF5A36] text-xs">
                🔒
              </span>
              <span>
                {unlockingSecret
                  ? lang === "ar"
                    ? "جاري الفتح..."
                    : "Unlocking..."
                  : lang === "ar"
                  ? "افتح بـ 50 🔥"
                  : "Unlock for 50 🔥"}
              </span>
            </button>
            <p className="text-[11px] font-medium text-slate-300">
              {lang === "ar"
                ? "اضغط لكشف الإجابة السرية"
                : "Tap to see the secret"}
            </p>
            {unlockError && (
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <p className="text-xs font-bold text-rose-300">{unlockError}</p>
                <Link
                  href="/store"
                  className="rounded-full bg-amber-500 px-3 py-0.5 text-[10px] font-extrabold text-white hover:bg-amber-600 transition"
                >
                  {lang === "ar" ? "شحن عملات ←" : "Get Coins →"}
                </Link>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {item.is_secret && (
            <span className="inline-block rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
              🔓 Secret Answer Unlocked
            </span>
          )}

          {item.text_body && (
            <Link
              href={`/q/${item.answer_id}`}
              className="block hover:opacity-85 transition"
            >
              <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                {item.text_body}
              </p>
            </Link>
          )}

          {item.photo_url && (
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <img
                src={voxaApi.resolveMediaUrl(item.photo_url) || item.photo_url}
                alt="Answer attachment"
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          {item.audio_url && (
            <VoiceWaveformPlayer
              audioUrl={item.audio_url}
              durationSec={item.audio_duration_sec}
              peaks={item.waveform_peaks}
            />
          )}
        </div>
      )}

      {/* Action Row: Heart + Emoji Reactions Bar (❤️ 😂 🔥 😮) | Chat Thread | Pin / Share / Delete */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-slate-400">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleLike}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold transition ${
              hasLiked || activeReaction === "heart"
                ? "bg-rose-50 text-[#FF3B5C] ring-1 ring-rose-200"
                : "text-slate-400 hover:bg-rose-50/60 hover:text-[#FF3B5C]"
            }`}
          >
            <Heart
              className={`h-4 w-4 ${
                hasLiked || activeReaction === "heart"
                  ? "fill-[#FF3B5C] text-[#FF3B5C]"
                  : ""
              }`}
            />
          </button>
          <button
            type="button"
            onClick={handleOpenReactors}
            title="See who reacted"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline transition"
          >
            {likes}
          </button>

          {/* Feature 5: Quick Emoji Reactions Bar (😂 🔥 😮) */}
          <div className="inline-flex items-center gap-1 rounded-full bg-slate-50 border border-slate-200/80 px-2 py-0.5">
            {(
              [
                { key: "laugh", emoji: "😂" },
                { key: "fire", emoji: "🔥" },
                { key: "wow", emoji: "😮" },
              ] as const
            ).map((rx) => {
              const count = reactions[rx.key] || 0;
              const isAct = activeReaction === rx.key;
              return (
                <button
                  key={rx.key}
                  type="button"
                  onClick={() => handleEmojiReact(rx.key)}
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold transition hover:scale-110 ${
                    isAct
                      ? "bg-orange-100 text-[#FF5A36]"
                      : "text-slate-600 hover:bg-slate-200/60"
                  }`}
                >
                  <span>{rx.emoji}</span>
                  {count > 0 && <span className="text-[10px]">{count}</span>}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowThread(!showThread)}
            className={`inline-flex items-center gap-1 text-xs font-extrabold transition ${
              showThread || comments.length > 0
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            <span>
              {comments.length > 0
                ? `${comments.length} Chat`
                : t.chatAnonymously}
            </span>
            {viewerUsername === item.author.username &&
              comments.filter((c) => c.is_approved === false).length > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                  {comments.filter((c) => c.is_approved === false).length}{" "}
                  {lang === "ar" ? "معلق" : "pending"}
                </span>
              )}
          </button>

          {viewerUsername && !isAuthor && (
            <button
              type="button"
              onClick={() => setShowTipBox((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold transition ${
                showTipBox
                  ? "bg-amber-100 text-amber-800"
                  : "text-slate-400 hover:bg-amber-50 hover:text-amber-700"
              }`}
            >
              <span>🪙</span>
              <span>{lang === "ar" ? "عملات" : "Tip"}</span>
            </button>
          )}
        </div>

        <div className="relative flex items-center gap-2.5">

          {onOpenStoryModal && (
            <button
              type="button"
              onClick={() => onOpenStoryModal(item)}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-[#FF5A36] transition"
            >
              <Share2 className="h-4 w-4" />
              <span className="hidden sm:inline">{t.share}</span>
            </button>
          )}

          {/* Clean ⋯ Overflow Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              title="More options"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute end-0 bottom-9 z-40 w-44 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl animate-voxa-pop">
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/q/${item.answer_id}`;
                      navigator.clipboard?.writeText(url).catch(() => {});
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {copiedLink
                        ? lang === "ar"
                          ? "تم نسخ الرابط!"
                          : "Link Copied!"
                        : lang === "ar"
                        ? "نسخ الرابط"
                        : "Copy Link"}
                    </span>
                  </button>

                  <Link
                    href={`/q/${item.answer_id}`}
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    <span>Open Permalink</span>
                  </Link>

                  {isAuthor && (
                    <button
                      type="button"
                      onClick={() => {
                        handleTogglePin();
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Pin className="h-3.5 w-3.5 text-[#FF5A36]" />
                      <span>{isPinned ? t.unpin : t.pinToProfile}</span>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-100" />

                  {isAuthor ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        handleDeleteAnswer();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{lang === "ar" ? "حذف الإجابة" : "Delete Answer"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReported(true);
                        setMenuOpen(false);
                        voxaApi
                          .reportAnswer(item.answer_id, "Reported from Q&A card", "web_user")
                          .catch(() => {});
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-bold text-amber-600 hover:bg-amber-50 transition"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>
                        {reported
                          ? lang === "ar"
                            ? "تم الإبلاغ ✓"
                            : "Reported ✓"
                          : lang === "ar"
                          ? "الإبلاغ عن الإجابة"
                          : "Report Answer"}
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* +N replies · Read more link */}
      {comments.length > 0 && !showThread && (
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs font-bold">
          <span className="text-[#FF5A36]">
            +{comments.length}{" "}
            {lang === "ar"
              ? comments.length === 1
                ? "رد"
                : "ردود"
              : comments.length === 1
              ? "reply"
              : "replies"}
          </span>
          <Link
            href={`/q/${item.answer_id}`}
            className="text-slate-400 hover:text-slate-800 transition"
          >
            {lang === "ar" ? "اقرأ المزيد ←" : "Read more →"}
          </Link>
        </div>
      )}

      {/* "Chat Anonymously" Back-and-Forth Thread */}
      {showTipBox && (
        <form
          onSubmit={handleSendTip}
          className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-900">
              {lang === "ar"
                ? `إرسال عملات إلى @${item.author.username}`
                : `Give coins to @${item.author.username}`}
            </span>
            <div className="flex items-center gap-1">
              {[5, 10, 25, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTipAmount(String(preset))}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold border transition ${
                    tipAmount === String(preset)
                      ? "border-amber-500 bg-amber-500 text-white"
                      : "border-amber-200 bg-white text-amber-800 hover:border-amber-400"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={10000}
              value={tipAmount}
              onChange={(e) => setTipAmount(e.target.value)}
              placeholder={lang === "ar" ? "أدخل أي عدد..." : "Any amount..."}
              className="min-w-0 flex-1 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={tipSending || !tipAmount || parseInt(tipAmount, 10) < 1}
              className="rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-50 transition"
            >
              {tipSending
                ? lang === "ar"
                  ? "جاري الإرسال..."
                  : "Sending..."
                : lang === "ar"
                ? "إرسال"
                : "Give"}
            </button>
          </div>
          {tipFeedback && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-amber-900">{tipFeedback}</p>
              {tipFeedback.toLowerCase().includes("not enough") && (
                <Link
                  href="/store"
                  className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-amber-600 transition"
                >
                  {lang === "ar" ? "شحن عملات ←" : "Get Coins →"}
                </Link>
              )}
            </div>
          )}
        </form>
      )}
      {(showThread || comments.length > 0) && (
        <div className="mt-3.5 space-y-2.5 rounded-2xl bg-slate-50 p-3.5 border border-slate-200/80">
          {comments.map((c) => {
            const isCreator = c.author_label === `@${item.author.username}`;
            return (
              <div
                key={c.id}
                className={`flex flex-col ${
                  isCreator ? "items-start" : "items-end"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-0.5 px-1">
                  <span className="text-[10px] font-bold text-slate-400">
                    {c.author_label}
                  </span>
                  {c.created_at && (
                    <span className="text-[9px] text-slate-400">
                      ·{" "}
                      {new Date(c.created_at).toLocaleString(
                        lang === "ar" ? "ar-EG" : "en-US",
                        {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        }
                      )}
                    </span>
                  )}
                  {c.is_approved === false && isAuthor && (
                    <button
                      type="button"
                      onClick={() => handleApproveComment(c.id)}
                      className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-200 transition"
                    >
                      {lang === "ar" ? "معلّق · موافقة" : "Pending · Approve"}
                    </button>
                  )}
                  {viewerUsername && c.author_label === `@${viewerUsername}` && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCommentId(c.id);
                        setEditingCommentBody(c.body);
                      }}
                      className="text-[10px] font-semibold text-slate-400 hover:text-slate-700 transition"
                    >
                      {lang === "ar" ? "تعديل" : "Edit"}
                    </button>
                  )}
                  {(isAuthor ||
                    (viewerUsername && c.author_label === `@${viewerUsername}`)) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(c.id)}
                      className="text-[10px] font-semibold text-slate-400 hover:text-rose-600 transition"
                    >
                      {lang === "ar" ? "حذف" : "Delete"}
                    </button>
                  )}
                </div>
                {editingCommentId === c.id ? (
                  <div className="w-full max-w-[85%] space-y-1.5">
                    <textarea
                      rows={2}
                      value={editingCommentBody}
                      onChange={(e) => setEditingCommentBody(e.target.value)}
                      className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#FF5A36] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingCommentEdit || !editingCommentBody.trim()}
                        onClick={() => handleSaveCommentEdit(c.id)}
                        className="rounded-full bg-[#FF5A36] px-3 py-0.5 text-[10px] font-bold text-white disabled:opacity-50"
                      >
                        {savingCommentEdit
                          ? lang === "ar"
                            ? "جاري الحفظ..."
                            : "Saving..."
                          : lang === "ar"
                          ? "حفظ"
                          : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(null);
                          setEditingCommentBody("");
                        }}
                        className="rounded-full bg-slate-200 px-3 py-0.5 text-[10px] font-bold text-slate-700"
                      >
                        {lang === "ar" ? "إلغاء" : "Cancel"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-xs font-semibold ${
                      isCreator
                        ? "bg-white border border-slate-200 text-slate-800"
                        : c.is_approved === false
                        ? "bg-slate-200 text-slate-700 border border-dashed border-slate-400"
                        : "bg-[#FF5A36] text-white"
                    }`}
                  >
                    {c.body}
                  </div>
                )}
                <div className="flex items-center gap-1 mt-1 px-1">
                  {["❤️", "🔥", "😂"].map((emoji) => {
                    const cnt = commentReactions[c.id]?.[emoji] || 0;
                    const active = userCommentReactions[c.id] === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => toggleCommentReaction(c.id, emoji)}
                        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold transition ${
                          active
                            ? "bg-orange-100 text-[#FF5A36] ring-1 ring-[#FF5A36]/40"
                            : "bg-white/80 text-slate-500 hover:bg-slate-200/70"
                        }`}
                      >
                        <span>{emoji}</span>
                        {cnt > 0 && <span>{cnt}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {pendingCommentNotice && (
            <p className="text-[11px] font-medium text-slate-500 px-1">
              {lang === "ar"
                ? `تم الإرسال — سيظهر في المحادثة بمجرد رد أو موافقة @${item.author.username}.`
                : `Sent — it will appear in this thread once @${item.author.username} replies or approves it.`}
            </p>
          )}

          {showThread && (
            <form
              onSubmit={handleSendComment}
              className="space-y-1.5 pt-1"
            >
              <div className="flex items-center justify-between gap-2">
                {viewerUsername ? (
                  <div className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setReplyAnon(false)}
                      className={`rounded-full px-2.5 py-0.5 transition ${
                        !replyAnon
                          ? "bg-white text-[#FF5A36] shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      @{viewerUsername}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyAnon(true)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition ${
                        replyAnon
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <EyeOff className="h-2.5 w-2.5" />
                      <span>{lang === "ar" ? "مجهول" : "Anonymous"}</span>
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                    <EyeOff className="h-2.5 w-2.5" />
                    <span>{lang === "ar" ? "رد مجهول" : "Anonymous"}</span>
                  </span>
                )}
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      if (!sendingComment && replyText.trim()) {
                        e.currentTarget.form?.requestSubmit();
                      }
                    }
                  }}
                  placeholder={
                    replyAnon
                      ? lang === "ar"
                        ? "أضف رداً مجهولاً..."
                        : "Reply anonymously to this answer..."
                      : lang === "ar"
                      ? `أضف رداً باسم @${viewerUsername || ""}...`
                      : `Reply as @${viewerUsername || ""}...`
                  }
                  className="min-w-0 flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !replyText.trim()}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FF5A36] text-white disabled:opacity-40"
                >
                  <Send className="h-3 w-3" />
                </button>
              </div>
            </form>
          )}
          <div ref={threadEndRef} />
        </div>
      )}

      {/* Who Reacted Modal */}
      {showReactors && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setShowReactors(false)}
        >
          <div
            className="w-full max-w-sm max-h-[75dvh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h4 className="text-sm font-bold text-slate-900">
                Reactions ({likes})
              </h4>
              <button
                type="button"
                onClick={() => setShowReactors(false)}
                className="rounded-full px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-3 space-y-2">
              {reactorsLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Loading reactions...
                </p>
              ) : reactors.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  No signed-in reactions yet.
                </p>
              ) : (
                reactors.map((r) => {
                  const emojiMap: Record<string, string> = {
                    heart: "❤️",
                    laugh: "😂",
                    fire: "🔥",
                    wow: "😮",
                  };
                  return (
                    <Link
                      key={r.user_id}
                      href={`/u/${r.username}`}
                      onClick={() => setShowReactors(false)}
                      className="flex items-center justify-between rounded-xl px-2.5 py-2 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={
                            voxaApi.resolveMediaUrl(r.avatar_url) ||
                            `https://api.dicebear.com/9.x/glass/svg?seed=${r.username}`
                          }
                          alt={r.display_name}
                          className="h-8 w-8 rounded-full border border-slate-200 object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-xs font-semibold text-slate-900">
                              {r.display_name}
                            </span>
                            {r.is_verified && <VerifiedBadge size="sm" />}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            @{r.username}
                          </div>
                        </div>
                      </div>
                      <span className="text-base">
                        {emojiMap[r.reaction] || "❤️"}
                      </span>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Threads-Style Quote & Repost Modal */}
      {quoteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setQuoteOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <Repeat2 className="h-4 w-4 text-[#FF5A36]" />
                <h4 className="text-sm font-bold text-slate-900">
                  Quote to your Wall
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setQuoteOpen(false)}
                className="rounded-full px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handlePublishQuote} className="p-4 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">
                  @{item.author.username} answered:
                </div>
                <p className="text-xs font-medium text-slate-800 line-clamp-3">
                  {item.text_body || item.question_body}
                </p>
              </div>
              <textarea
                rows={3}
                dir="auto"
                maxLength={400}
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                placeholder="Add your take..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
              />
              {quoteDone ? (
                <p className="text-xs font-semibold text-emerald-600">
                  Quoted to your Wall!
                </p>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={quoting || quoteText.trim().length < 2}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 transition"
                  >
                    <Repeat2 className="h-3.5 w-3.5" />
                    <span>{quoting ? "Posting..." : "Post Quote"}</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </article>
  );
}
