"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  NotificationActivityItem,
  UserPublicProfile,
} from "@voxa/shared";
import {
  Bell,
  Heart,
  Home,
  Inbox,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  MessageCircleQuestion,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  AUTH_USER_KEY,
  clearStoredAuth,
  getStoredToken,
  setStoredAuth,
  voxaApi,
} from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { isSfxMuted, playVoxaSfx, toggleSfxMuted } from "@/lib/sfx";
import { applyVoxaTheme, getVoxaTheme, toggleVoxaTheme, VoxaTheme } from "@/lib/theme";
import { AskComposerModal } from "./AskComposerModal";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [askModalOpen, setAskModalOpen] = useState(false);

  const [creators, setCreators] = useState<UserPublicProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [navSearchOpen, setNavSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationActivityItem[]>([]);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [theme, setTheme] = useState<VoxaTheme>("light");
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [globalBanner, setGlobalBanner] = useState<string | null>(null);

  const isStandalonePublicPage =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname?.startsWith("/ctrl-admin");

  useEffect(() => {
    if (isStandalonePublicPage) return;
    voxaApi
      .getGlobalAnnouncement()
      .then((ann) => {
        if (ann.active && ann.message) setGlobalBanner(ann.message);
        else setGlobalBanner(null);
      })
      .catch(() => {});
  }, [isStandalonePublicPage, pathname]);

  useEffect(() => {
    setSfxMuted(isSfxMuted());
    const savedTheme = getVoxaTheme();
    setTheme(savedTheme);
    applyVoxaTheme(savedTheme);

    const onSfx = () => setSfxMuted(isSfxMuted());
    const onTheme = () => setTheme(getVoxaTheme());
    window.addEventListener("voxa-sfx-change", onSfx);
    window.addEventListener("voxa-theme-change", onTheme);
    return () => {
      window.removeEventListener("voxa-sfx-change", onSfx);
      window.removeEventListener("voxa-theme-change", onTheme);
    };
  }, []);

  // Real-time Server-Sent Events (SSE) stream for live Inbox & Notifications
  useEffect(() => {
    const token = getStoredToken();
    if (!token || isStandalonePublicPage) return;

    const url = `${voxaApi.backendOrigin}/api/v1/events/stream?token=${encodeURIComponent(
      token
    )}`;
    const es = new EventSource(url);

    es.addEventListener("new_question", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data);
        playVoxaSfx("pop");
        setLiveToast(
          data.is_super_ask
            ? `👑 VIP Super Ask: "${data.body}"`
            : `💬 New Question: "${data.body}"`
        );
        window.dispatchEvent(new Event("voxa-live-event"));
        setTimeout(() => setLiveToast(null), 4500);
      } catch {
        // ignore
      }
    });

    es.addEventListener("new_comment", () => {
      window.dispatchEvent(new Event("voxa-live-event"));
    });

    return () => {
      es.close();
    };
  }, [currentUser?.id, isStandalonePublicPage]);

  const syncUser = () => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (raw) {
      try {
        setCurrentUser(JSON.parse(raw));
        return;
      } catch {
        // ignore
      }
    }
    setCurrentUser(null);
  };

  useEffect(() => {
    syncUser();
    window.addEventListener("voxa-auth-change", syncUser);
    return () => window.removeEventListener("voxa-auth-change", syncUser);
  }, []);

  useEffect(() => {
    if (!drawerOpen && !navSearchOpen) return;
    const q = searchQuery.trim();
    if (q) {
      voxaApi
        .listCreators(q)
        .then(setCreators)
        .catch(() => {});
    } else if (getStoredToken()) {
      voxaApi
        .getMyFollowing()
        .then(setCreators)
        .catch(() => setCreators([]));
    } else {
      setCreators([]);
    }
  }, [drawerOpen, navSearchOpen, searchQuery]);

  useEffect(() => {
    if (notifOpen && getStoredToken()) {
      voxaApi
        .getNotifications()
        .then(setNotifications)
        .catch(() => setNotifications([]));
    }
  }, [notifOpen]);

  const profileHref = currentUser ? `/u/${currentUser.username}` : "/login";

  if (isStandalonePublicPage) {
    return null;
  }

  return (
    <>
      {globalBanner && (
        <div className="bg-gradient-to-r from-[#FF3B5C] to-[#FF5A36] px-4 py-2 text-center text-xs font-extrabold text-white shadow-xs">
          📢 {globalBanner}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          {/* Left: Hamburger Menu + Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu and friends search"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF5A36] text-white shadow-sm shadow-[#FF5A36]/25">
                <MessageCircleQuestion className="h-4 w-4" />
              </div>
              <span className="text-xl font-black tracking-tight text-slate-900">
                voxa<span className="text-[#FF5A36]">.fm</span>
              </span>
            </Link>
          </div>

          {/* Center/Right Icon Bar */}
          <nav className="flex items-center gap-1 sm:gap-1.5">
            {/* Feature 1: 1-Tap Arabic / English (EN | عربي) RTL/LTR Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              title="Switch Language (English / العربية)"
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-black text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              {lang === "en" ? "عربي" : "EN"}
            </button>

            {/* Late-Night Dark Mode Toggle (☀️ / 🌙) */}
            <button
              type="button"
              onClick={() => {
                const next = toggleVoxaTheme();
                setTheme(next);
                playVoxaSfx("pop");
              }}
              title={
                theme === "dark"
                  ? "Switch to Daylight White"
                  : "Switch to Late-Night Dark Mode"
              }
              aria-label="Toggle dark mode"
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {/* Live Global User Search Bar */}
            <div className="relative hidden sm:block">
              <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 focus-within:border-[#FF5A36] focus-within:bg-white transition">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setNavSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setNavSearchOpen(true);
                  }}
                  placeholder={t.searchPeople}
                  className="w-32 md:w-44 bg-transparent text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-[10px] font-bold text-slate-400 hover:text-slate-700"
                  >
                    ✕
                  </button>
                )}
              </div>

              {navSearchOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNavSearchOpen(false)}
                  />
                  <div className="absolute end-0 mt-2 z-40 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                    <div className="border-b border-slate-100 px-3.5 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      {searchQuery.trim()
                        ? `Results for "${searchQuery.trim()}"`
                        : "Discover Users"}
                    </div>
                    {creators.length === 0 ? (
                      <div className="p-4 text-center text-xs font-semibold text-slate-400">
                        No users found.
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {creators.slice(0, 8).map((c) => (
                          <Link
                            key={c.id}
                            href={`/u/${c.username}`}
                            onClick={() => setNavSearchOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2.5 hover:bg-orange-50/60 transition"
                          >
                            <img
                              src={
                                voxaApi.resolveMediaUrl(c.avatar_url) ||
                                `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                              }
                              alt={c.display_name}
                              className="h-8 w-8 rounded-full border border-slate-200 object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 truncate text-xs font-extrabold text-slate-900">
                                <span className="truncate">{c.display_name}</span>
                                {c.is_verified && (
                                  <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-sky-500 text-[8px] font-black text-white">
                                    ✓
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] font-bold text-[#FF5A36]">
                                @{c.username}
                              </div>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Tactile Sound FX Mute/Unmute Toggle */}
            <button
              type="button"
              onClick={() => {
                const muted = toggleSfxMuted();
                setSfxMuted(muted);
                if (!muted) playVoxaSfx("pop");
              }}
              title={sfxMuted ? "Unmute UI Sound FX" : "Mute UI Sound FX"}
              aria-label="Toggle sound effects"
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              {sfxMuted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#FF5A36]" />
              )}
            </button>

            <Link
              href="/wall"
              title="Community Wall"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                pathname === "/wall"
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Home className="h-4 w-4" />
              <span className="hidden md:inline">{t.wall}</span>
            </Link>

            <Link
              href="/inbox"
              title="Questions Inbox"
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                pathname?.startsWith("/inbox")
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Inbox className="h-4 w-4" />
              <span className="hidden md:inline">{t.inbox}</span>
            </Link>

            <Link
              href={profileHref}
              title={currentUser ? `@${currentUser.username}` : "My Profile"}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                pathname?.startsWith("/u/")
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <User className="h-4 w-4" />
              <span className="hidden md:inline">
                {currentUser ? `@${currentUser.username}` : t.profile}
              </span>
            </Link>

            {/* Live Activity / Notifications Lightning Bolt (Image 2 & 4) */}
            <button
              type="button"
              onClick={() => setNotifOpen(!notifOpen)}
              title="Notifications & Alerts"
              className={`relative rounded-full p-2 transition ${
                notifOpen
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Zap className="h-4 w-4" />
              {currentUser && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF3B5C]" />
              )}
            </button>

            <Link
              href="/settings"
              title="Settings"
              className={`rounded-full p-2 transition ${
                pathname?.startsWith("/settings")
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Settings className="h-4 w-4" />
            </Link>

            {/* Coral Square [+] Button from Image 2 Laptop Top Right */}
            <button
              type="button"
              onClick={() => setAskModalOpen(true)}
              title="Ask a Question"
              className="ml-1 flex h-8 w-9 items-center justify-center rounded-lg bg-[#FF5A36] text-white shadow-sm hover:bg-[#e94d2b] transition"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  clearStoredAuth();
                  router.push("/");
                }}
                title="Sign Out"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <Link
                href="/login"
                className="ml-1 inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Log in</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* Live Notifications Dropdown Modal (⚡) */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center sm:justify-end bg-slate-900/30 p-4 pt-16 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#FF5A36] fill-[#FF5A36]" />
                <h3 className="text-sm font-black text-slate-900">
                  Notifications & Activity
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!currentUser ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  Log in or create an account to see your questions, likes, and
                  chat replies.
                </p>
                <Link
                  href="/login"
                  onClick={() => setNotifOpen(false)}
                  className="inline-block rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-extrabold text-white"
                >
                  Log in / Sign up
                </Link>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No recent notifications yet.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 my-2">
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.link}
                    onClick={() => setNotifOpen(false)}
                    className="flex items-start gap-3 py-3 hover:bg-slate-50 rounded-xl px-2 transition"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        n.kind === "like"
                          ? "bg-rose-50 text-[#FF3B5C]"
                          : n.kind === "comment"
                          ? "bg-sky-50 text-sky-500"
                          : "bg-orange-50 text-[#FF5A36]"
                      }`}
                    >
                      {n.kind === "like" ? (
                        <Heart className="h-4 w-4 fill-current" />
                      ) : n.kind === "comment" ? (
                        <MessageCircle className="h-4 w-4" />
                      ) : (
                        <Inbox className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-slate-900">
                        {n.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {n.subtitle}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <div className="fixed inset-0 -z-10" onClick={() => setNotifOpen(false)} />
        </div>
      )}

      {/* Slide-Out Navigation & Friends Search Drawer (Image 1 Right Phone) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex bg-slate-900/50 backdrop-blur-xs">
          <div className="relative flex h-full w-80 max-w-[85vw] flex-col justify-between bg-white p-5 shadow-2xl overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="text-lg font-black text-slate-900">
                  voxa<span className="text-[#FF5A36]">.fm</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="py-3 space-y-1 border-b border-slate-100">
                <Link
                  href="/wall"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                >
                  <Home className="h-4 w-4 text-[#FF5A36]" />
                  <span>Community Wall</span>
                </Link>

                <Link
                  href={profileHref}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                >
                  <User className="h-4 w-4 text-[#FF5A36]" />
                  <span>My profile</span>
                </Link>

                <Link
                  href="/inbox"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                >
                  <div className="flex items-center gap-3">
                    <Bell className="h-4 w-4 text-[#FF5A36]" />
                    <span>Questions & alerts</span>
                  </div>
                  <span className="rounded-full bg-[#FF3B5C] px-2 py-0.5 text-[10px] font-black text-white">
                    New
                  </span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                >
                  <Settings className="h-4 w-4 text-[#FF5A36]" />
                  <span>Settings</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                >
                  <Shield className="h-4 w-4 text-[#FF5A36]" />
                  <span>Safety & more</span>
                </Link>
              </div>

              <div className="pt-4">
                <div className="relative mb-4">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search people..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <Link
                    href="/login"
                    onClick={() => setDrawerOpen(false)}
                    className="flex flex-col items-center group"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-[#FF5A36] text-[#FF5A36] group-hover:bg-orange-50 transition">
                      <UserPlus className="h-5 w-5" />
                    </div>
                    <span className="mt-1.5 text-[11px] font-bold text-[#FF5A36]">
                      Add friends
                    </span>
                  </Link>

                  {creators.map((c) => (
                    <Link
                      key={c.id}
                      href={`/u/${c.username}`}
                      onClick={() => setDrawerOpen(false)}
                      className="flex flex-col items-center group"
                    >
                      <div className="relative">
                        <img
                          src={
                            voxaApi.resolveMediaUrl(c.avatar_url) ||
                            `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                          }
                          alt={c.display_name}
                          className="h-14 w-14 rounded-full border border-slate-200 object-cover group-hover:border-[#FF5A36] transition"
                        />
                        {c.is_verified && (
                          <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-[8px] font-bold text-white ring-2 ring-white">
                            ✓
                          </span>
                        )}
                      </div>
                      <span className="mt-1.5 truncate w-full text-[11px] font-bold text-slate-700 group-hover:text-[#FF5A36]">
                        {c.display_name.split(" ")[0]}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <AskComposerModal
        isOpen={askModalOpen}
        onClose={() => setAskModalOpen(false)}
        recipientUsername={currentUser?.username || "layla"}
        recipientDisplayName={currentUser?.display_name || "Layla Al-Mansoor"}
        recipientAvatar={currentUser?.avatar_url}
      />

      {liveToast && (
        <Link
          href="/inbox"
          className="fixed bottom-24 right-5 z-50 flex items-center gap-2 rounded-2xl border border-[#FF5A36] bg-slate-900 px-4 py-3 text-xs font-extrabold text-white shadow-2xl animate-voxa-pop"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="max-w-xs truncate">{liveToast}</span>
        </Link>
      )}
    </>
  );
}
