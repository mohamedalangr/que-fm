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
  HelpCircle,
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
import {
  QUE_ACCENT_PALETTES,
  QUE_PROFILE_MODES,
  VoxaTheme,
  applyAccentTheme,
  applyVoxaTheme,
  getVoxaTheme,
  initAccentTheme,
  resolveProfileMode,
  toggleVoxaTheme,
} from "@/lib/theme";
import { AskComposerModal } from "./AskComposerModal";
import { VerifiedBadge } from "./QueBadges";
import { WelcomeTourModal } from "./WelcomeTourModal";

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
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(new Set());
  const [sfxMuted, setSfxMuted] = useState(false);
  const [theme, setTheme] = useState<VoxaTheme>("light");
  const [accentHex, setAccentHex] = useState("#FF5A36");
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [globalBanner, setGlobalBanner] = useState<string | null>(null);
  const [tourSeen, setTourSeen] = useState(true);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const seen = window.localStorage.getItem("que_tutorial_seen") === "1";
    setTourSeen(seen);
    if (
      currentUser &&
      !seen &&
      pathname !== "/" &&
      pathname !== "/login" &&
      pathname !== "/signup" &&
      !pathname?.startsWith("/ctrl-admin")
    ) {
      setTourOpen(true);
    }
  }, [currentUser, pathname]);

  useEffect(() => {
    const isPublicAuthOrLanding =
      pathname === "/" || pathname === "/login" || pathname === "/signup";
    if (isPublicAuthOrLanding || !currentUser) {
      setAccentHex("#FF5A36");
      applyAccentTheme("#FF5A36", false);
      return;
    }
    setAccentHex(initAccentTheme(currentUser.accent_color));
  }, [currentUser, pathname]);

  const handleSelectAccent = async (hex: string) => {
    setAccentHex(hex);
    applyAccentTheme(hex);
    playVoxaSfx("pop");
    if (getStoredToken()) {
      try {
        const updated = await voxaApi.updateProfile({ accent_color: hex });
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
        setCurrentUser(updated);
      } catch {
        // local theme already applied
      }
    }
  };

  const handleToggleOnlineStatus = async () => {
    if (!currentUser || !getStoredToken()) return;
    const nextOnline = currentUser.is_online === false;
    setCurrentUser({ ...currentUser, is_online: nextOnline });
    playVoxaSfx("pop");
    try {
      const updated = await voxaApi.updateProfile({ is_online: nextOnline });
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
      setCurrentUser(updated);
      window.dispatchEvent(new Event("voxa-auth-change"));
    } catch {
      // ignore
    }
  };

  const handleSelectMode = async (modeId: string) => {
    if (!currentUser || !getStoredToken()) return;
    setCurrentUser({ ...currentUser, mood_emoji: modeId });
    playVoxaSfx("pop");
    try {
      const updated = await voxaApi.updateProfile({ mood_emoji: modeId });
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
      setCurrentUser(updated);
      window.dispatchEvent(new Event("voxa-auth-change"));
    } catch {
      // ignore
    }
  };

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
    if (typeof window === "undefined" || !currentUser?.id) {
      setReadNotifIds(new Set());
      return;
    }
    try {
      const raw = window.localStorage.getItem(`que_read_notifs_${currentUser.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setReadNotifIds(new Set(parsed.map(String)));
          return;
        }
      }
    } catch {
      // ignore
    }
    setReadNotifIds(new Set());
  }, [currentUser?.id]);

  const persistReadNotifIds = (next: Set<string>) => {
    setReadNotifIds(next);
    if (typeof window !== "undefined" && currentUser?.id) {
      try {
        window.localStorage.setItem(
          `que_read_notifs_${currentUser.id}`,
          JSON.stringify(Array.from(next).slice(-120))
        );
      } catch {
        // ignore
      }
    }
  };

  const markNotificationRead = (notifId: string) => {
    if (readNotifIds.has(notifId)) return;
    const next = new Set(readNotifIds);
    next.add(notifId);
    persistReadNotifIds(next);
  };

  const markAllNotificationsRead = () => {
    const next = new Set(readNotifIds);
    notifications.forEach((n) => next.add(n.id));
    persistReadNotifIds(next);
  };

  const unreadCount = notifications.filter((n) => !readNotifIds.has(n.id)).length;

  const refreshNotifications = () => {
    if (!getStoredToken() || isStandalonePublicPage) {
      setNotifications([]);
      return;
    }
    voxaApi
      .getNotifications()
      .then(setNotifications)
      .catch(() => {});
  };

  useEffect(() => {
    if (isStandalonePublicPage) return;
    refreshNotifications();
    const onLive = () => refreshNotifications();
    window.addEventListener("voxa-live-event", onLive);
    window.addEventListener("voxa-inbox-change", onLive);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible" && getStoredToken()) {
        refreshNotifications();
      }
    }, 30000);
    return () => {
      window.removeEventListener("voxa-live-event", onLive);
      window.removeEventListener("voxa-inbox-change", onLive);
      window.clearInterval(poll);
    };
  }, [currentUser?.id, isStandalonePublicPage]);

  // Presence lifecycle: online on open/focus, offline on tab close
  useEffect(() => {
    if (isStandalonePublicPage || !currentUser?.id) return;
    const setOnline = () => {
      if (!getStoredToken()) return;
      voxaApi.updateProfile({ is_online: true }).catch(() => {});
    };
    const setOfflineKeepalive = () => {
      const token = getStoredToken();
      if (!token) return;
      try {
        fetch(`${voxaApi.backendOrigin}/api/v1/users/me`, {
          method: "PATCH",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ is_online: false }),
        }).catch(() => {});
      } catch {
        // ignore
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") setOnline();
    };
    setOnline();
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === "visible") setOnline();
    }, 180000);
    window.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", setOfflineKeepalive);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", setOfflineKeepalive);
    };
  }, [currentUser?.id, isStandalonePublicPage]);

  useEffect(() => {
    if (notifOpen && getStoredToken()) {
      refreshNotifications();
    }
  }, [notifOpen]);

  const profileHref = currentUser ? `/u/${currentUser.username}` : "/login";

  if (isStandalonePublicPage) {
    return null;
  }

  return (
    <>
      {globalBanner && (
        <div className="bg-slate-900 px-4 py-2 text-center text-xs font-medium text-white">
          {globalBanner}
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3">
          {/* Left: Hamburger Menu + Logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu and friends search"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href={currentUser ? "/wall" : "/"}
              className="flex items-center gap-2 shrink-0 whitespace-nowrap"
            >
              <img
                src="/voxa-mark.svg"
                alt="Que.fm logo"
                className="h-8 w-8 rounded-xl shadow-sm shadow-flame/25 shrink-0"
              />
              <span className="text-xl font-black tracking-tight text-ink">
                que<span className="text-flame">.fm</span>
              </span>
            </Link>
          </div>

          {/* Center/Right Icon Bar */}
          <nav className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            {/* Live Global User Search Bar */}
            <div className="relative hidden lg:block">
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
                  className="w-32 xl:w-44 bg-transparent text-xs font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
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
                                {c.is_verified && <VerifiedBadge size="sm" />}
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

            <Link
              href="/wall"
              title="Community Wall"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                pathname === "/wall"
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Home className="h-4 w-4" />
              <span className="hidden md:inline">{t.wall}</span>
            </Link>

            <Link
              href="/following"
              title="People You Follow"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                pathname?.startsWith("/following")
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Users className="h-4 w-4" />
              <span className="hidden md:inline">
                {lang === "ar" ? "المتابَعون" : "Following"}
              </span>
            </Link>

            <Link
              href="/store"
              title="Coin Store"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                pathname?.startsWith("/store")
                  ? "bg-amber-50 text-amber-700"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span>🪙</span>
              <span className="hidden md:inline">
                {lang === "ar" ? "المتجر" : "Store"}
              </span>
            </Link>

            <Link
              href="/inbox"
              title="Questions Inbox"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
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
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                pathname?.startsWith("/u/")
                  ? "bg-orange-50 text-[#FF5A36]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <User className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline max-w-[96px] truncate">
                {currentUser ? `@${currentUser.username}` : t.profile}
              </span>
            </Link>

            {/* Anchored Notifications Bell & Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                title="Notifications & Alerts"
                aria-label="Notifications"
                className={`relative rounded-full p-2 transition ${
                  notifOpen
                    ? "bg-orange-50 text-flame"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Bell className="h-4 w-4" />
                {currentUser && unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF3B5C] px-1 text-[9px] font-black text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div
                    dir={lang === "ar" ? "rtl" : "ltr"}
                    className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:end-0 sm:top-auto sm:mt-2.5 z-40 sm:w-96 max-h-[75dvh] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-voxa-pop"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-flame" />
                        <h3 className="text-xs font-black text-slate-900">
                          {lang === "ar"
                            ? "الإشعارات والنشاط"
                            : "Notifications & Activity"}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {currentUser && unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-[#FF5A36] hover:bg-orange-100 transition"
                          >
                            {lang === "ar" ? "تحديد الكل كمقروء" : "Mark all read"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          aria-label="Close notifications"
                          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {!currentUser ? (
                      <div className="p-6 text-center space-y-3">
                        <p className="text-xs text-slate-500">
                          Log in or create an account to see your questions, likes, and replies.
                        </p>
                        <Link
                          href="/login"
                          onClick={() => setNotifOpen(false)}
                          className="inline-block rounded-full bg-flame px-5 py-2 text-xs font-extrabold text-white"
                        >
                          Log in / Sign up
                        </Link>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-7 text-center space-y-1">
                        <p className="text-xs font-semibold text-slate-700">
                          {lang === "ar" ? "لا توجد إشعارات بعد" : "No notifications yet"}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {lang === "ar"
                            ? "ستظهر الأسئلة الجديدة والتفاعلات والردود هنا."
                            : "New questions, likes, and replies will appear here."}
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 px-2 py-1.5">
                        {notifications.map((n) => {
                          const isRead = readNotifIds.has(n.id);
                          return (
                            <Link
                              key={n.id}
                              href={n.link}
                              onClick={() => {
                                markNotificationRead(n.id);
                                setNotifOpen(false);
                              }}
                              className={`flex items-start gap-3 rounded-2xl px-2.5 py-2.5 hover:bg-slate-50 transition ${
                                isRead ? "opacity-65" : "bg-orange-50/35"
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                  n.kind === "like"
                                    ? "bg-rose-50 text-[#FF3B5C]"
                                    : n.kind === "comment"
                                    ? "bg-sky-50 text-sky-500"
                                    : n.kind === "follow"
                                    ? "bg-violet-50 text-violet-600"
                                    : "bg-orange-50 text-flame"
                                }`}
                              >
                                {n.kind === "like" ? (
                                  <Heart className="h-4 w-4 fill-current" />
                                ) : n.kind === "comment" ? (
                                  <MessageCircle className="h-4 w-4" />
                                ) : n.kind === "follow" ? (
                                  <UserPlus className="h-4 w-4" />
                                ) : (
                                  <Inbox className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-extrabold text-slate-900">
                                  {n.title}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {n.subtitle}
                                </p>
                              </div>
                              {!isRead && (
                                <span
                                  className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#FF5A36]"
                                  aria-label="Unread"
                                />
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}

                    {currentUser && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center">
                        <Link
                          href="/inbox"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs font-extrabold text-flame hover:underline"
                        >
                          {lang === "ar"
                            ? "فتح صندوق الوارد ←"
                            : "Open Full Inbox →"}
                        </Link>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {currentUser && !tourSeen && (
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                title={lang === "ar" ? "دليل الاستخدام السريع" : "Quick Guide"}
                aria-label="Quick Guide"
                className="rounded-full p-2 text-[#FF5A36] bg-orange-50 hover:bg-orange-100 transition"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            )}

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
                onClick={async () => {
                  await voxaApi.updateProfile({ is_online: false }).catch(() => {});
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

      {/* Slide-Out Navigation & Friends Search Drawer (Image 1 Right Phone) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex bg-slate-900/50 backdrop-blur-xs">
          <div className="relative flex h-full w-80 max-w-[85vw] flex-col justify-between bg-white p-5 shadow-2xl overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="text-lg font-black text-slate-900">
                  que<span className="text-[#FF5A36]">.fm</span>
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
                          <VerifiedBadge
                            size="sm"
                            className="absolute -bottom-0.5 -right-0.5"
                          />
                        )}
                      </div>
                      <span className="mt-1.5 truncate w-full text-[11px] font-bold text-slate-700 group-hover:text-[#FF5A36]">
                        {c.display_name.split(" ")[0]}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Clean Preferences Strip (Language, Dark Mode, Sound FX, App Color) */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {lang === "ar" ? "التفضيلات" : "Preferences"}
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <span className="text-xs font-semibold text-slate-700">
                    {lang === "ar" ? "لون التطبيق" : "App Color"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {QUE_ACCENT_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        title={p.name}
                        aria-label={`Set theme color to ${p.name}`}
                        onClick={() => handleSelectAccent(p.hex)}
                        style={{ backgroundColor: p.hex }}
                        className={`h-5 w-5 rounded-full transition hover:scale-110 ${
                          accentHex.toLowerCase() === p.hex.toLowerCase()
                            ? "ring-2 ring-offset-2 ring-slate-900 scale-110"
                            : "opacity-80 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {currentUser && (
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            currentUser.is_online !== false
                              ? "bg-emerald-500"
                              : "bg-slate-400"
                          }`}
                        />
                        <span className="text-xs font-semibold text-slate-700">
                          {lang === "ar" ? "الحالة: " : "Status: "}
                          {currentUser.is_online !== false
                            ? lang === "ar"
                              ? "نشط"
                              : "Active"
                            : lang === "ar"
                            ? "غير متصل"
                            : "Offline"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleOnlineStatus}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          currentUser.is_online !== false
                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {currentUser.is_online !== false
                          ? lang === "ar"
                            ? "تحويل لغير متصل"
                            : "Set Offline"
                          : lang === "ar"
                          ? "تحويل لنشط"
                          : "Set Active"}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {lang === "ar" ? "وضع الملف الشخصي" : "Profile Mode"}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {QUE_PROFILE_MODES.map((m) => {
                          const isCurrent =
                            resolveProfileMode(currentUser.mood_emoji)?.id ===
                            m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleSelectMode(m.id)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                isCurrent
                                  ? "bg-slate-900 text-white"
                                  : "bg-white border border-slate-200 text-slate-600 hover:border-slate-300"
                              }`}
                            >
                              {lang === "ar" ? m.labelAr : m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={toggleLang}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-slate-700 hover:border-flame hover:text-flame transition"
                  >
                    {lang === "en" ? "🌐 عربي" : "🌐 EN"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = toggleVoxaTheme();
                      setTheme(next);
                      playVoxaSfx("pop");
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-slate-700 hover:border-flame hover:text-flame transition"
                  >
                    {theme === "dark" ? "☀️ Light" : "🌙 Dark"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const muted = toggleSfxMuted();
                      setSfxMuted(muted);
                      if (!muted) playVoxaSfx("pop");
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-slate-700 hover:border-flame hover:text-flame transition"
                  >
                    {sfxMuted ? "🔇 Muted" : "🔊 SFX"}
                  </button>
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
        recipientUsername={currentUser?.username}
        recipientDisplayName={currentUser?.display_name}
        recipientAvatar={currentUser?.avatar_url}
        allowRecipientPicker={true}
      />

      <WelcomeTourModal
        isOpen={tourOpen}
        username={currentUser?.username}
        onClose={(markSeen) => {
          setTourOpen(false);
          if (markSeen && typeof window !== "undefined") {
            window.localStorage.setItem("que_tutorial_seen", "1");
            setTourSeen(true);
          }
        }}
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
