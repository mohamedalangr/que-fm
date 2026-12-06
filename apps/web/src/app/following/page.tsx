"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QACardItem, UserPublicProfile } from "@voxa/shared";
import {
  CheckCircle2,
  EyeOff,
  Flame,
  MessageCircleQuestion,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AUTH_USER_KEY, getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { resolveProfileMode } from "@/lib/theme";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { VerifiedBadge } from "@/components/QueBadges";

export default function FollowingPage() {
  const { lang } = useVoxaLang();
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [following, setFollowing] = useState<UserPublicProfile[]>([]);
  const [allCreators, setAllCreators] = useState<UserPublicProfile[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active">("all");
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [storyItem, setStoryItem] = useState<QACardItem | null>(null);

  // Inline Quick Ask Drawer state
  const [quickAskUsername, setQuickAskUsername] = useState<string | null>(null);
  const [quickAskBody, setQuickAskBody] = useState("");
  const [quickAskAnon, setQuickAskAnon] = useState(true);
  const [sendingAsk, setSendingAsk] = useState(false);
  const [selectedUsernames, setSelectedUsernames] = useState<string[]>([]);
  const [batchBody, setBatchBody] = useState("");
  const [batchAnon, setBatchAnon] = useState(true);
  const [sendingBatch, setSendingBatch] = useState(false);

  const toggleSelectUser = (username: string) => {
    setSelectedUsernames((prev) => {
      if (prev.includes(username)) {
        return prev.filter((u) => u !== username);
      }
      if (prev.length >= 50) {
        showToast(
          lang === "ar"
            ? "الحد الأقصى 50 مستخدماً لكل سؤال"
            : "Maximum 50 users per question"
        );
        return prev;
      }
      return [...prev, username];
    });
  };

  const handleSendBatchAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUsernames.length === 0 || batchBody.trim().length < 2) return;
    setSendingBatch(true);
    try {
      const results = await Promise.allSettled(
        selectedUsernames.slice(0, 50).map((username) =>
          voxaApi.submitQuestion({
            recipient_username: username,
            body: batchBody.trim(),
            is_anonymous: batchAnon,
          })
        )
      );
      const succeeded = results.filter((r) => r.status === "fulfilled").length;
      playVoxaSfx("success");
      showToast(
        lang === "ar"
          ? `تم إرسال سؤالك إلى ${succeeded} من ${selectedUsernames.length} متابَع`
          : `Question sent to ${succeeded} of ${selectedUsernames.length} selected`
      );
      if (succeeded > 0) {
        setBatchBody("");
        setSelectedUsernames([]);
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not send batch question"
      );
    } finally {
      setSendingBatch(false);
    }
  };
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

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

  const loadData = async () => {
    const token = getStoredToken();
    if (!token) {
      setIsSignedIn(false);
      setLoading(false);
      return;
    }
    setIsSignedIn(true);
    setLoading(true);
    try {
      const [people, answers, creators] = await Promise.all([
        voxaApi.getMyFollowing(),
        voxaApi.getFeed("following"),
        voxaApi.listCreators(),
      ]);
      setFollowing(people);
      setFeed(answers);
      setAllCreators(creators);
    } catch {
      setFollowing([]);
      setFeed([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUnfollow = async (username: string) => {
    setBusyUser(username);
    try {
      await voxaApi.toggleFollow(username);
      setFollowing((prev) => prev.filter((u) => u.username !== username));
      setFeed((prev) =>
        prev.filter((item) => item.author.username !== username)
      );
      if (quickAskUsername === username) setQuickAskUsername(null);
    } catch {
      // ignore
    } finally {
      setBusyUser(null);
    }
  };

  const handleFollowSuggested = async (person: UserPublicProfile) => {
    setBusyUser(person.username);
    try {
      const res = await voxaApi.toggleFollow(person.username);
      if (res.following) {
        setFollowing((prev) => [
          { ...person, is_followed_by_me: true },
          ...prev,
        ]);
        const freshFeed = await voxaApi.getFeed("following");
        setFeed(freshFeed);
        showToast(
          lang === "ar"
            ? `تتابع الآن @${person.username}`
            : `Now following @${person.username}`
        );
      }
    } catch {
      // ignore
    } finally {
      setBusyUser(null);
    }
  };

  const handleSendQuickAsk = async (
    e: React.FormEvent,
    recipientUsername: string
  ) => {
    e.preventDefault();
    if (quickAskBody.trim().length < 2) return;
    setSendingAsk(true);
    try {
      const res = await voxaApi.submitQuestion({
        recipient_username: recipientUsername,
        body: quickAskBody.trim(),
        is_anonymous: quickAskAnon,
      });
      playVoxaSfx("success");
      showToast(res.message || `Question sent to @${recipientUsername}`);
      if (res.vibe_shield_passed) {
        setQuickAskBody("");
        setQuickAskUsername(null);
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not send question right now"
      );
    } finally {
      setSendingAsk(false);
    }
  };

  const activeCount = useMemo(
    () => following.filter((u) => u.is_online !== false).length,
    [following]
  );

  const filteredPeople = useMemo(() => {
    return following.filter((u) => {
      if (statusFilter === "active" && u.is_online === false) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q)
      );
    });
  }, [following, statusFilter, query]);

  const suggestedCreators = useMemo(() => {
    const followedSet = new Set(following.map((f) => f.username));
    return allCreators
      .filter(
        (c) =>
          !followedSet.has(c.username) &&
          (!currentUsername || c.username !== currentUsername)
      )
      .slice(0, 6);
  }, [allCreators, following, currentUsername]);

  if (!loading && !isSignedIn) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          <Users className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Sign in to see your Following feed
        </h1>
        <p className="text-sm text-slate-500">
          Follow people on Que.fm to see their latest answers and ask them
          questions from one place.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center rounded-xl bg-[#FF5A36] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#e94d2b] transition"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:right-6 z-50 flex items-center justify-center sm:justify-start gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF5A36]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Section: People You Follow */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {lang === "ar" ? "المتابَعون" : "Following"}{" "}
                <span className="text-sm font-semibold text-slate-400">
                  ({following.length})
                </span>
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {lang === "ar"
                  ? "اسأل مباشرة، أو تصفّح النشطين الآن"
                  : "Send a quick question inline or browse who is active now"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {following.length > 0 && (
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === "all"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {lang === "ar" ? "الكل" : "All"} ({following.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("active")}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === "active"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>
                    {lang === "ar" ? "نشط الآن" : "Active"} ({activeCount})
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              title={lang === "ar" ? "تحديث" : "Refresh"}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 disabled:opacity-50 transition"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>

            {following.length > 0 && (
              <div className="flex flex-1 sm:flex-initial items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 focus-within:border-[#FF5A36] focus-within:bg-white transition min-w-[150px]">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={lang === "ar" ? "بحث..." : "Filter people..."}
                  className="w-full sm:w-36 bg-transparent text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : filteredPeople.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">
              {following.length === 0
                ? lang === "ar"
                  ? "لا تتابع أحداً بعد"
                  : "You aren't following anyone yet"
                : statusFilter === "active"
                ? lang === "ar"
                  ? "لا يوجد متابَعون نشطون في هذه اللحظة"
                  : "None of the people you follow are active right now"
                : lang === "ar"
                ? "لا توجد نتائج مطابقة"
                : "No matching people found"}
            </p>
            <p className="text-xs text-slate-500">
              {following.length === 0
                ? lang === "ar"
                  ? "اختر من المقترحين أدناه أو تصفح الحائط لمتابعة صناع المحتوى."
                  : "Follow creators from the suggestions below or explore the Wall."
                : statusFilter === "active"
                ? lang === "ar"
                  ? "يمكنك التبديل إلى (الكل) لإرسال سؤال يصلهم فور عودتهم."
                  : "Switch back to All to leave them a question anytime."
                : lang === "ar"
                ? "جرّب اسماً آخر."
                : "Try a different name or username."}
            </p>
            {statusFilter === "active" && following.length > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className="mt-1 inline-flex items-center justify-center rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
              >
                {lang === "ar" ? "عرض الكل" : "Show All Following"}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Multi-select (up to 50) toolbar & batch composer */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700">
                  {lang === "ar"
                    ? `المحددون: ${selectedUsernames.length} / 50`
                    : `Selected: ${selectedUsernames.length} / 50`}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUsernames(
                        filteredPeople.slice(0, 50).map((p) => p.username)
                      )
                    }
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
                  >
                    {lang === "ar" ? "تحديد الكل (حتى 50)" : "Select All (up to 50)"}
                  </button>
                  {selectedUsernames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedUsernames([])}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 transition"
                    >
                      {lang === "ar" ? "مسح" : "Clear"}
                    </button>
                  )}
                </div>
              </div>

              {selectedUsernames.length > 0 && (
                <form onSubmit={handleSendBatchAsk} className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={batchBody}
                    onChange={(e) => setBatchBody(e.target.value)}
                    placeholder={
                      lang === "ar"
                        ? `اسأل ${selectedUsernames.length} متابَعاً دفعة واحدة...`
                        : `Ask ${selectedUsernames.length} selected friends at once...`
                    }
                    className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setBatchAnon(true)}
                        className={`rounded-full px-3 py-1 transition ${
                          batchAnon
                            ? "bg-slate-900 text-white"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {lang === "ar" ? "مجهول" : "Anonymous"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchAnon(false)}
                        className={`rounded-full px-3 py-1 transition ${
                          !batchAnon
                            ? "bg-[#FF5A36] text-white"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {currentUsername ? `@${currentUsername}` : lang === "ar" ? "باسمي" : "My Username"}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={sendingBatch || batchBody.trim().length < 2}
                      className="rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#e84e2c] disabled:opacity-50 transition"
                    >
                      {sendingBatch
                        ? lang === "ar"
                          ? "جاري الإرسال..."
                          : "Sending..."
                        : lang === "ar"
                        ? `إرسال إلى ${selectedUsernames.length}`
                        : `Send to ${selectedUsernames.length}`}
                    </button>
                  </div>
                </form>
              )}
            </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredPeople.map((person) => {
              const isQuickAsking = quickAskUsername === person.username;
              const isSelected = selectedUsernames.includes(person.username);
              return (
                <div
                  key={person.id}
                  className={`rounded-xl border p-3 transition ${
                    isQuickAsking
                      ? "border-[#FF5A36] bg-white shadow-xs sm:col-span-2"
                      : isSelected
                      ? "border-[#FF5A36]/70 bg-orange-50/30"
                      : "border-slate-200/80 bg-slate-50/60 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectUser(person.username)}
                      aria-label={`Select @${person.username}`}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#FF5A36] focus:ring-[#FF5A36] cursor-pointer"
                    />
                    <Link
                      href={`/u/${person.username}`}
                      className="flex items-center gap-2.5 min-w-0 flex-1"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={
                            voxaApi.resolveMediaUrl(person.avatar_url) ||
                            `https://api.dicebear.com/9.x/glass/svg?seed=${person.username}`
                          }
                          alt={person.display_name}
                          className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                        />
                        <span
                          title={
                            person.is_online !== false ? "Active" : "Offline"
                          }
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full ring-2 ring-white ${
                            person.is_online !== false
                              ? "bg-emerald-500"
                              : "bg-slate-400"
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {person.display_name}
                          </span>
                          {person.is_verified && <VerifiedBadge size="sm" />}
                        </div>
                        <div className="flex items-center gap-1.5 truncate text-xs text-slate-400">
                          <span className="truncate">@{person.username}</span>
                          {resolveProfileMode(person.mood_emoji) && (
                            <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 shrink-0">
                              {lang === "ar"
                                ? resolveProfileMode(person.mood_emoji)?.labelAr
                                : resolveProfileMode(person.mood_emoji)?.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAskUsername(
                            isQuickAsking ? null : person.username
                          );
                          setQuickAskBody("");
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          isQuickAsking
                            ? "bg-slate-900 text-white"
                            : "bg-[#FF5A36] text-white hover:bg-[#e94d2b]"
                        }`}
                      >
                        <MessageCircleQuestion className="h-3.5 w-3.5" />
                        <span>
                          {isQuickAsking
                            ? lang === "ar"
                              ? "إغلاق"
                              : "Close"
                            : lang === "ar"
                            ? "اسأل"
                            : "Quick Ask"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busyUser === person.username}
                        onClick={() => handleUnfollow(person.username)}
                        title="Unfollow"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 transition"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Slide-Down Quick Ask Form */}
                  {isQuickAsking && (
                    <form
                      onSubmit={(e) => handleSendQuickAsk(e, person.username)}
                      className="mt-3 pt-3 border-t border-slate-100 space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          autoFocus
                          dir="auto"
                          maxLength={300}
                          value={quickAskBody}
                          onChange={(e) => setQuickAskBody(e.target.value)}
                          placeholder={
                            lang === "ar"
                              ? `اكتب سؤالك لـ @${person.username}...`
                              : `Ask @${person.username} anything...`
                          }
                          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sendingAsk || quickAskBody.trim().length < 2}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5A36] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#e94d2b] disabled:opacity-45 shrink-0 transition"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>
                            {sendingAsk
                              ? "..."
                              : lang === "ar"
                              ? "إرسال"
                              : "Send"}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <button
                          type="button"
                          onClick={() => setQuickAskAnon(!quickAskAnon)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-600 hover:border-slate-300 transition"
                        >
                          {quickAskAnon ? (
                            <>
                              <EyeOff className="h-3 w-3 text-[#FF5A36]" />
                              <span>
                                {lang === "ar"
                                  ? "إرسال كمجهول"
                                  : "Sending Anonymously"}
                              </span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3 text-emerald-600" />
                              <span>
                                {lang === "ar"
                                  ? "إرسال باسمي العلني"
                                  : "Sending Publicly"}
                              </span>
                            </>
                          )}
                        </button>

                        <Link
                          href={`/u/${person.username}`}
                          className="font-semibold text-slate-400 hover:text-[#FF5A36] transition"
                        >
                          {lang === "ar"
                            ? "فتح الملف الكامل ←"
                            : "Open full profile →"}
                        </Link>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
          </div>
        )}
      </section>

      {/* Suggested Creators Discovery Rail */}
      {!loading && suggestedCreators.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              <Sparkles className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>
                {lang === "ar"
                  ? "صناع محتوى مقترحون للمتابعة"
                  : "Suggested Voices to Follow"}
              </span>
            </div>
            <Link
              href="/wall"
              className="text-xs font-semibold text-slate-400 hover:text-[#FF5A36] transition"
            >
              {lang === "ar" ? "عرض الكل" : "See all"}
            </Link>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {suggestedCreators.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 hover:bg-white hover:border-slate-200 transition"
              >
                <Link
                  href={`/u/${c.username}`}
                  className="flex items-center gap-2.5 min-w-0 flex-1"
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
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <span className="truncate text-[#FF5A36] font-medium">
                        @{c.username}
                      </span>
                      <span>·</span>
                      <Flame className="h-2.5 w-2.5 text-[#FF5A36] fill-[#FF5A36]" />
                      <span>{c.answered_count || 0} ans</span>
                    </div>
                  </div>
                </Link>

                <button
                  type="button"
                  disabled={busyUser === c.username}
                  onClick={() => handleFollowSuggested(c)}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF5A36] disabled:opacity-50 shrink-0 transition"
                >
                  <UserPlus className="h-3 w-3" />
                  <span>{lang === "ar" ? "متابعة" : "Follow"}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Section: Following-Only Feed */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-slate-900">
            {lang === "ar" ? "أحدث إجابات المتابَعين" : "Latest from Following"}
          </h2>
          <Link
            href="/wall"
            className="text-xs font-semibold text-slate-500 hover:text-[#FF5A36] transition"
          >
            {lang === "ar" ? "تصفح الحائط العام ←" : "View Everyone on Wall →"}
          </Link>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : feed.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2 shadow-sm">
            <p className="text-sm font-semibold text-slate-700">
              {lang === "ar"
                ? "لا توجد إجابات من المتابَعين بعد"
                : "No answers from your Following yet"}
            </p>
            <p className="text-xs text-slate-500">
              {lang === "ar"
                ? "استخدم زر (اسأل) أعلاه لإرسال أول سؤال لأصدقائك."
                : "Use Quick Ask above to send a friend a question — their reply will appear right here."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {feed.map((item) => (
              <QACard
                key={item.answer_id}
                item={item}
                onOpenStoryModal={setStoryItem}
              />
            ))}
          </div>
        )}
      </section>

      {storyItem && (
        <StoryCardModal card={storyItem} onClose={() => setStoryItem(null)} />
      )}
    </div>
  );
}
