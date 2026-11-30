"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QACardItem, UserPublicProfile } from "@voxa/shared";
import {
  MessageCircleQuestion,
  RefreshCw,
  Search,
  UserMinus,
  Users,
} from "lucide-react";
import { getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { resolveProfileMode } from "@/lib/theme";
import { QACard } from "@/components/QACard";
import { StoryCardModal } from "@/components/StoryCardModal";
import { VerifiedBadge } from "@/components/QueBadges";

export default function FollowingPage() {
  const { lang } = useVoxaLang();
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [following, setFollowing] = useState<UserPublicProfile[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [unfollowing, setUnfollowing] = useState<string | null>(null);
  const [storyItem, setStoryItem] = useState<QACardItem | null>(null);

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
      const [people, answers] = await Promise.all([
        voxaApi.getMyFollowing(),
        voxaApi.getFeed("following"),
      ]);
      setFollowing(people);
      setFeed(answers);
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
    setUnfollowing(username);
    try {
      await voxaApi.toggleFollow(username);
      setFollowing((prev) => prev.filter((u) => u.username !== username));
      setFeed((prev) =>
        prev.filter((item) => item.author.username !== username)
      );
    } catch {
      // ignore
    } finally {
      setUnfollowing(null);
    }
  };

  const filteredPeople = following.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q)
    );
  });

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
      {/* Top Section: People You Follow */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                {lang === "ar" ? "المتابَعون" : "Following"}{" "}
                <span className="text-sm font-semibold text-slate-400">
                  ({following.length})
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                {lang === "ar"
                  ? "اسأل أو زُر أو ألغِ متابعة الأشخاص بسهولة"
                  : "Quickly ask, visit, or unfollow people you follow"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              title={lang === "ar" ? "تحديث" : "Refresh"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            {following.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-[#FF5A36] focus-within:bg-white transition">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={lang === "ar" ? "بحث..." : "Filter people..."}
                  className="w-full sm:w-44 bg-transparent text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
                />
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
                ? "You aren't following anyone yet"
                : "No matching people found"}
            </p>
            <p className="text-xs text-slate-500">
              {following.length === 0
                ? "Explore the Wall to discover people and follow them."
                : "Try a different name or username."}
            </p>
            {following.length === 0 && (
              <Link
                href="/wall"
                className="mt-2 inline-flex items-center justify-center rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e94d2b] transition"
              >
                Explore Wall
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredPeople.map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 hover:bg-white transition"
              >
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
                      title={person.is_online !== false ? "Active" : "Offline"}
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
                      <span>@{person.username}</span>
                      {resolveProfileMode(person.mood_emoji) && (
                        <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {lang === "ar"
                            ? resolveProfileMode(person.mood_emoji)?.labelAr
                            : resolveProfileMode(person.mood_emoji)?.label}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/u/${person.username}`}
                    title={`Ask ${person.display_name}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FF5A36] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#e94d2b] transition"
                  >
                    <MessageCircleQuestion className="h-3.5 w-3.5" />
                    <span>{lang === "ar" ? "اسأل" : "Ask"}</span>
                  </Link>
                  <button
                    type="button"
                    disabled={unfollowing === person.username}
                    onClick={() => handleUnfollow(person.username)}
                    title="Unfollow"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 transition"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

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
              No answers from your Following yet
            </p>
            <p className="text-xs text-slate-500">
              When people you follow answer questions, they will appear right
              here.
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
