"use client";

import React, { useEffect, useState } from "react";
import {
  AdminModerationQuestionItem,
  AdminOverviewResponse,
  QACardItem,
  UserPublicProfile,
} from "@voxa/shared";
import {
  Activity,
  BadgeCheck,
  Ban,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Coins,
  Crown,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Flag,
  Flame,
  Heart,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  Mic,
  RefreshCw,
  Search,
  Send,
  Server,
  Shield,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  clearStoredAuth,
  getStoredToken,
  setStoredAuth,
  voxaApi,
} from "@/lib/api";

interface AdminAnalytics {
  trends_7d: Array<{
    date: string;
    label: string;
    users: number;
    questions: number;
    answers: number;
    blocked: number;
  }>;
  content_mix: {
    text: number;
    voice: number;
    photo: number;
    secret: number;
    super_ask: number;
  };
  top_creators: Array<{
    username: string;
    display_name: string;
    answered_count: number;
    total_likes_count: number;
    coins_balance: number;
    streak_days: number;
  }>;
}

interface AuditLogEntry {
  id: string;
  admin_username: string;
  action: string;
  target: string;
  details: string;
  created_at: string;
}

export default function CtrlAdminPortalPage() {
  const [adminUser, setAdminUser] = useState<UserPublicProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loginUsername, setLoginUsername] = useState("que_admin");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    "overview" | "users" | "verifications" | "inquiries" | "reports" | "broadcast" | "moderation" | "content" | "audit" | "system"
  >("overview");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [systemHealth, setSystemHealth] = useState<{
    environment: string;
    firebase_rtdb: boolean;
    firebase_project_id: string;
    media_storage_provider: string;
    smtp_configured: boolean;
    cors_origins: string[];
    access_token_expire_days: number;
  } | null>(null);
  const [featureFlags, setFeatureFlags] = useState<{
    allow_signups: boolean;
    maintenance_mode: boolean;
  }>({ allow_signups: true, maintenance_mode: false });
  const [liveAnswers, setLiveAnswers] = useState<
    Array<{
      answer_id: string;
      author_id?: string;
      author_username: string;
      author_display_name: string;
      question_body: string;
      answer_body: string;
      answer_type: string;
      audio_url?: string | null;
      photo_url?: string | null;
      is_secret?: boolean;
      comments_count?: number;
      likes_count: number;
      created_at: string;
    }>
  >([]);
  const [answerSearch, setAnswerSearch] = useState("");
  const [loadingAnswers, setLoadingAnswers] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  const handleLoadSystemHealth = async () => {
    try {
      const [h, flags] = await Promise.all([
        voxaApi.getAdminSystemHealth(),
        voxaApi.getAdminFeatureFlags(),
      ]);
      setSystemHealth(h);
      setFeatureFlags({
        allow_signups: flags.allow_signups,
        maintenance_mode: flags.maintenance_mode,
      });
    } catch {
      // ignore
    }
  };

  const handleToggleFlag = async (key: "allow_signups" | "maintenance_mode") => {
    const next = { ...featureFlags, [key]: !featureFlags[key] };
    setFeatureFlags(next);
    try {
      await voxaApi.updateAdminFeatureFlags(next);
      showToast("System switch updated");
    } catch {
      showToast("Failed to update system switch");
    }
  };

  const handleLoadLiveAnswers = async (q = answerSearch) => {
    setLoadingAnswers(true);
    try {
      const list = await voxaApi.listAdminAnswers(q);
      setLiveAnswers(list);
    } catch {
      setLiveAnswers([]);
    } finally {
      setLoadingAnswers(false);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      await voxaApi.clearAdminCache();
      showToast("Backend user caches cleared");
    } catch {
      showToast("Could not clear cache");
    } finally {
      setClearingCache(false);
    }
  };

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [usersList, setUsersList] = useState<UserPublicProfile[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<
    "all" | "verified" | "boosted" | "suspended" | "admins"
  >("all");
  const [blockedWordsInput, setBlockedWordsInput] = useState("");
  const [savingBlockedWords, setSavingBlockedWords] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [blockedQs, setBlockedQs] = useState<AdminModerationQuestionItem[]>([]);
  const [recentAnswers, setRecentAnswers] = useState<QACardItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [verifRequests, setVerifRequests] = useState<
    Array<{
      user_id: string;
      username: string;
      display_name: string;
      avatar_url?: string;
      reason: string;
      social_link?: string;
      status: "pending" | "approved" | "rejected";
      admin_note?: string;
      reviewed_by?: string;
      created_at: string;
    }>
  >([]);
  const [inquiries, setInquiries] = useState<
    Array<{
      tracking_code: string;
      name: string;
      email: string;
      username: string;
      topic: string;
      message: string;
      status: string;
      admin_reply: string;
      replied_by: string;
      created_at: string;
    }>
  >([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [inquiryFilter, setInquiryFilter] = useState<
    "all" | "open" | "replied" | "resolved"
  >("all");
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [wcActive, setWcActive] = useState(true);
  const [wcTitle, setWcTitle] = useState("Weekly Hot Take 🔥");
  const [wcPrompt, setWcPrompt] = useState("");
  const [wcCoins, setWcCoins] = useState("25");
  const [auditSearch, setAuditSearch] = useState("");
  const [myNewAdminPass, setMyNewAdminPass] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [contentReports, setContentReports] = useState<
    Array<{
      id: string;
      answer_id: string;
      reporter: string;
      reason: string;
      status: string;
      created_at: string;
      answer_exists?: boolean;
      author_id?: string;
      author_username?: string;
      author_is_suspended?: boolean;
      question_body?: string;
      answer_body?: string;
      audio_url?: string | null;
      photo_url?: string | null;
    }>
  >([]);
  const [bannedFingerprints, setBannedFingerprints] = useState<
    Array<{
      fingerprint: string;
      fingerprint_short: string;
      reason: string;
      banned_by: string;
      created_at: string;
    }>
  >([]);
  const [verifNotes, setVerifNotes] = useState<Record<string, string>>({});

  // Broadcast & Announcement state
  const [bannerActive, setBannerActive] = useState(false);
  const [bannerMessage, setBannerMessage] = useState("");
  const [bannerExpiresHours, setBannerExpiresHours] = useState<number>(0);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastAudience, setBroadcastAudience] = useState<
    "all" | "verified" | "boosted" | "active_streaks"
  >("all");
  const [broadcastTag, setBroadcastTag] = useState("general");
  const [broadcastSuperAsk, setBroadcastSuperAsk] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Deep User Inspector Modal state
  const [inspectedUser, setInspectedUser] = useState<UserPublicProfile | null>(
    null
  );
  const [inspectedDetails, setInspectedDetails] = useState<{
    email: string;
    vibe_filter_level: string;
    last_streak_date?: string | null;
    recent_answers: Array<{
      answer_id: string;
      question_body: string;
      answer_body: string;
      audio_url?: string | null;
      photo_url?: string | null;
      likes_count: number;
      created_at: string;
    }>;
  } | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [customCoinsInput, setCustomCoinsInput] = useState("");
  const [resetPassInput, setResetPassInput] = useState("");
  const [directNoteInput, setDirectNoteInput] = useState("");
  const [sendingDirectNote, setSendingDirectNote] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadControllerData = async (search = userSearch) => {
    const t0 = performance.now();
    setRefreshing(true);
    try {
      const boot = await voxaApi.adminBootstrap();
      setApiLatencyMs(Math.round(performance.now() - t0));
      setOverview(boot.overview);
      setAnalytics(boot.analytics);
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        setUsersList(
          boot.users.filter(
            (u) =>
              u.username.toLowerCase().includes(q) ||
              u.display_name.toLowerCase().includes(q)
          )
        );
      } else {
        setUsersList(boot.users);
      }
      setBlockedQs(boot.blocked_questions);
      setBannerActive(boot.announcement.active);
      setBannerMessage(boot.announcement.message || "");
      setAuditLogs(boot.audit_logs);
      setVerifRequests(boot.verification_requests);
      setInquiries(boot.inquiries);
      setContentReports(boot.content_reports);
      setBannedFingerprints(boot.banned_fingerprints || []);
      if (boot.weekly_challenge) {
        setWcActive(boot.weekly_challenge.active);
        setWcTitle(boot.weekly_challenge.title);
        setWcPrompt(boot.weekly_challenge.prompt);
        setWcCoins(String(boot.weekly_challenge.reward_coins ?? 25));
      }
      if (boot.blocked_words) {
        setBlockedWordsInput(boot.blocked_words.words || "");
      }
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    voxaApi
      .getMe()
      .then((me) => {
        if (me.is_admin) {
          setAdminUser(me);
          loadControllerData("");
        } else {
          setAdminUser(null);
        }
      })
      .catch(() => setAdminUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    const t = setTimeout(() => {
      voxaApi
        .adminListUsers(userSearch)
        .then(setUsersList)
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [userSearch, adminUser]);

  // Live Auto-Refresh Monitor (15s)
  useEffect(() => {
    if (!adminUser || !autoRefresh) return;
    const interval = setInterval(() => {
      loadControllerData(userSearch);
    }, 15000);
    return () => clearInterval(interval);
  }, [adminUser, autoRefresh, userSearch]);

  // Quick Admin Jump Bar (Ctrl+K / Cmd+K)
  useEffect(() => {
    if (!adminUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setJumpOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setJumpOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [adminUser]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await voxaApi.login(loginUsername.trim(), loginPassword);
      if (!res.user.is_admin) {
        setLoginError(
          "Access denied: this account does not have Platform Controller privileges."
        );
        return;
      }
      setStoredAuth(res.access_token, res.user);
      setAdminUser(res.user);
      await loadControllerData("");
    } catch (err: unknown) {
      setLoginError(
        err instanceof Error ? err.message : "Invalid controller credentials."
      );
    }
  };

  const handleExportUsersCsv = () => {
    const headers = [
      "id",
      "username",
      "display_name",
      "coins_balance",
      "streak_days",
      "answered_count",
      "followers_count",
      "is_boosted",
      "is_admin",
      "is_suspended",
      "created_at",
    ];
    const rows = usersList.map((u) =>
      [
        u.id,
        u.username,
        `"${(u.display_name || "").replace(/"/g, '""')}"`,
        u.coins_balance ?? 0,
        u.streak_days ?? 0,
        u.answered_count ?? 0,
        u.followers_count ?? 0,
        Boolean(u.is_boosted),
        Boolean(u.is_admin),
        Boolean(u.is_suspended),
        u.created_at,
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `quefm-users-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Exported Users CSV!");
  };

  const handleExportModerationJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      overview,
      blocked_questions: blockedQs,
      recent_answers: recentAnswers,
      audit_logs: auditLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `quefm-moderation-report-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Exported Moderation & Audit Report JSON!");
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-xs font-bold text-slate-400">
        Verifying Platform Controller session...
      </div>
    );
  }

  // Separate Standalone Admin Login Gate
  if (!adminUser) {
    return (
      <div className="mx-auto flex min-h-[82vh] max-w-md flex-col justify-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl animate-voxa-pop">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
            <Shield className="h-6 w-6 text-[#FF5A36]" />
          </div>

          <h1 className="text-center text-2xl font-black text-slate-900">
            Que.fm Platform Controller
          </h1>
          <p className="mt-1 text-center text-xs font-semibold text-slate-500">
            Restricted Administration Portal • Separate from User Access
          </p>

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Controller Username or Email
              </label>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Controller Password
              </label>
              <input
                type="password"
                required
                placeholder="Enter controller password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />
            </div>

            {loginError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-slate-900 py-3 text-sm font-extrabold text-white shadow-md hover:bg-slate-800 transition"
            >
              <Lock className="h-4 w-4 text-[#FF5A36]" />
              <span>Enter Administration Console</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const maxTrendVal = Math.max(
    1,
    ...(analytics?.trends_7d || []).map((d) =>
      Math.max(d.users, d.questions, d.answers)
    )
  );

  const filteredUsers = usersList.filter((u) => {
    if (userFilter === "verified") return Boolean(u.is_verified);
    if (userFilter === "boosted") return Boolean(u.is_boosted);
    if (userFilter === "suspended") return Boolean(u.is_suspended);
    if (userFilter === "admins") return Boolean(u.is_admin);
    return true;
  });

  return (
    <div className="w-full py-1 space-y-5">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Clean Executive Controller Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Shield className="h-4 w-4 text-[#FF5A36]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                que<span className="text-[#FF5A36]">.fm</span> Admin
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500">
              @{adminUser.username} · Firebase RTDB · Cloudinary
              {apiLatencyMs !== null ? ` · ${apiLatencyMs}ms` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setJumpQuery("");
              setJumpOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
          >
            <Search className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>Quick Jump</span>
            <kbd className="hidden sm:inline rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => loadControllerData(userSearch)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              autoRefresh
                ? "bg-emerald-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>{autoRefresh ? "Live 15s" : "Auto-Refresh"}</span>
          </button>

          {/* Clean Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div className="absolute end-0 mt-2 z-40 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-2xl">
                  <button
                    type="button"
                    onClick={async () => {
                      setExportMenuOpen(false);
                      try {
                        const data = await voxaApi.exportAdminBackup();
                        const blob = new Blob([JSON.stringify(data, null, 2)], {
                          type: "application/json",
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `quefm-backup-${new Date().toISOString().slice(0, 10)}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        showToast("Full Database JSON Backup downloaded");
                      } catch {
                        showToast("Could not export backup");
                      }
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Database className="h-3.5 w-3.5 text-slate-400" />
                    <span>Full DB Backup (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      handleExportUsersCsv();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span>Users Directory (CSV)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      handleExportModerationJson();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Shield className="h-3.5 w-3.5 text-slate-400" />
                    <span>Moderation Report (JSON)</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              clearStoredAuth();
              setAdminUser(null);
              setLoginPassword("");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Executive Two-Column Sidebar + Content Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 lg:sticky lg:top-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs space-y-4">
          {(
            [
              {
                group: "Core",
                items: [
                  { id: "overview", label: "Overview", icon: LayoutDashboard, badge: 0 },
                  { id: "users", label: "Users", icon: Users, badge: usersList.length },
                ],
              },
              {
                group: "Moderation",
                items: [
                  {
                    id: "verifications",
                    label: "Verifications",
                    icon: BadgeCheck,
                    badge: verifRequests.filter((r) => r.status === "pending").length,
                  },
                  {
                    id: "inquiries",
                    label: "Inquiries",
                    icon: Mail,
                    badge: inquiries.filter((i) => i.status === "open").length,
                  },
                  {
                    id: "reports",
                    label: "Reports",
                    icon: Flag,
                    badge: contentReports.length,
                  },
                  {
                    id: "moderation",
                    label: "Spam Queue",
                    icon: ShieldAlert,
                    badge: blockedQs.length,
                  },
                  {
                    id: "content",
                    label: "Live Answers",
                    icon: MessageSquare,
                    badge: liveAnswers.length,
                  },
                ],
              },
              {
                group: "System",
                items: [
                  { id: "broadcast", label: "Broadcasts", icon: Megaphone, badge: 0 },
                  { id: "audit", label: "Audit Log", icon: FileText, badge: auditLogs.length },
                  { id: "system", label: "System Health", icon: Server, badge: 0 },
                ],
              },
            ] as const
          ).map((section) => (
            <div key={section.group} className="space-y-1">
              <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {section.group}
              </div>
              {section.items.map((tb) => {
                const isActive = activeTab === tb.id;
                const Icon = tb.icon;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tb.id);
                      if (tb.id === "system") handleLoadSystemHealth();
                      if (tb.id === "content") handleLoadLiveAnswers();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      isActive
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#FF5A36]" : "text-slate-400"}`} />
                      <span className="truncate">{tb.label}</span>
                    </span>
                    {tb.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          isActive
                            ? "bg-white/25 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {tb.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <div className="lg:col-span-9 space-y-5 min-w-0">

      {/* TAB 1: OVERVIEW KPIs + 7-DAY GROWTH CHARTS + TOP CREATORS */}
      {activeTab === "overview" && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {[
              {
                label: "Total Users",
                value: overview.total_users,
                icon: Users,
                onClick: () => {
                  setUserFilter("all");
                  setActiveTab("users");
                },
              },
              {
                label: "Total Questions",
                value: overview.total_questions,
                icon: Activity,
                onClick: () => setActiveTab("moderation"),
              },
              {
                label: "Published Answers",
                value: overview.total_answers,
                icon: CheckCircle2,
                onClick: () => {
                  setActiveTab("content");
                  handleLoadLiveAnswers();
                },
              },
              {
                label: "Pending Inbox Qs",
                value: overview.pending_questions,
                icon: Zap,
                onClick: () => setActiveTab("broadcast"),
              },
              {
                label: "Blocked Spam / Muted",
                value: overview.blocked_questions,
                icon: ShieldAlert,
                onClick: () => setActiveTab("moderation"),
              },
              {
                label: "VIP Super Asks",
                value: overview.super_asks,
                icon: Crown,
                onClick: () => {
                  setActiveTab("content");
                  handleLoadLiveAnswers();
                },
              },
              {
                label: "15s Voice Replies",
                value: overview.voice_answers,
                icon: Mic,
                onClick: () => {
                  setActiveTab("content");
                  handleLoadLiveAnswers();
                },
              },
              {
                label: "Boosted Creators",
                value: overview.boosted_creators,
                icon: Zap,
                onClick: () => {
                  setUserFilter("boosted");
                  setActiveTab("users");
                },
              },
              {
                label: "Suspended Accounts",
                value: overview.suspended_users,
                icon: Ban,
                onClick: () => {
                  setUserFilter("suspended");
                  setActiveTab("users");
                },
              },
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={stat.onClick}
                className="group rounded-2xl border border-slate-200 bg-white p-4 text-start shadow-2xs hover:border-slate-300 hover:bg-slate-50/50 transition"
              >
                <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <stat.icon className="h-3.5 w-3.5 text-[#FF5A36]" />
                    <span>{stat.label}</span>
                  </span>
                  <ExternalLink className="h-3 w-3 text-slate-300 opacity-0 group-hover:opacity-100 transition" />
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {stat.value}
                </div>
              </button>
            ))}
          </div>

          {/* 7-Day Activity Trend Bar Chart */}
          {analytics && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BarChart3 className="h-4 w-4 text-[#FF5A36]" />
                    <span>7-Day Platform Activity</span>
                  </h2>
                  <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-sky-500" />
                      Users
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#FF5A36]" />
                      Questions
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Answers
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-40 pt-2">
                  {analytics.trends_7d.map((day) => (
                    <div
                      key={day.date}
                      className="flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div className="flex items-end gap-1 h-28 w-full justify-center">
                        <div
                          title={`Users: ${day.users}`}
                          className="w-2 rounded-t bg-sky-500 transition-all"
                          style={{
                            height: `${Math.max(
                              6,
                              Math.round((day.users / maxTrendVal) * 100)
                            )}%`,
                          }}
                        />
                        <div
                          title={`Questions: ${day.questions}`}
                          className="w-2 rounded-t bg-[#FF5A36] transition-all"
                          style={{
                            height: `${Math.max(
                              6,
                              Math.round((day.questions / maxTrendVal) * 100)
                            )}%`,
                          }}
                        />
                        <div
                          title={`Answers: ${day.answers}`}
                          className="w-2 rounded-t bg-emerald-500 transition-all"
                          style={{
                            height: `${Math.max(
                              6,
                              Math.round((day.answers / maxTrendVal) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">
                        {day.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Content Mix + Top Creators */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <h2 className="text-sm font-bold text-slate-900 mb-3">
                    Content Mix Breakdown
                  </h2>
                  <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                    <div className="rounded-xl bg-slate-50 p-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-slate-600">
                        <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                        Text
                      </span>
                      <span className="font-bold text-slate-900">
                        {analytics.content_mix.text}
                      </span>
                    </div>
                    <div className="rounded-xl bg-orange-50 p-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[#FF5A36]">
                        <Mic className="h-3.5 w-3.5" />
                        Voice
                      </span>
                      <span className="font-bold text-slate-900">
                        {analytics.content_mix.voice}
                      </span>
                    </div>
                    <div className="rounded-xl bg-sky-50 p-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sky-600">
                        <ImageIcon className="h-3.5 w-3.5" />
                        Photo
                      </span>
                      <span className="font-bold text-slate-900">
                        {analytics.content_mix.photo}
                      </span>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-amber-700">
                        <EyeOff className="h-3.5 w-3.5" />
                        Secret
                      </span>
                      <span className="font-bold text-slate-900">
                        {analytics.content_mix.secret}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 mb-2.5">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    <span>Top 5 Creators</span>
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {analytics.top_creators.map((c, idx) => (
                      <div
                        key={c.username}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <a
                          href={`/u/${c.username}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-slate-900 hover:text-[#FF5A36] truncate"
                        >
                          #{idx + 1} @{c.username}
                        </a>
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-500 shrink-0">
                          <span className="inline-flex items-center gap-0.5">
                            {c.total_likes_count}
                            <Heart className="h-3 w-3 text-rose-500" />
                          </span>
                          <span>· {c.answered_count} ans ·</span>
                          <span className="inline-flex items-center gap-0.5">
                            {c.coins_balance}
                            <Flame className="h-3 w-3 text-amber-500" />
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USERS CONTROLLER + INSPECTOR */}
      {activeTab === "users" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search accounts by @username or display name..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-xs font-semibold text-slate-900 focus:border-[#FF5A36] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${usersList.length})` },
                  {
                    id: "verified",
                    label: `Verified (${usersList.filter((u) => u.is_verified).length})`,
                  },
                  {
                    id: "boosted",
                    label: `Boosted (${usersList.filter((u) => u.is_boosted).length})`,
                  },
                  {
                    id: "suspended",
                    label: `Suspended (${usersList.filter((u) => u.is_suspended).length})`,
                  },
                  {
                    id: "admins",
                    label: `Admins (${usersList.filter((u) => u.is_admin).length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    userFilter === f.id
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {selectedUserIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-orange-200 bg-orange-50/70 px-4 py-2.5 text-xs">
              <span className="font-bold text-slate-900">
                {selectedUserIds.size} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      const targets = usersList.filter((u) =>
                        selectedUserIds.has(u.id)
                      );
                      const updated = await Promise.all(
                        targets.map((u) =>
                          voxaApi.adminUpdateUser(u.id, {
                            coins_balance: (u.coins_balance || 0) + 100,
                          })
                        )
                      );
                      const byId = new Map(updated.map((u) => [u.id, u]));
                      setUsersList((prev) =>
                        prev.map((u) => byId.get(u.id) || u)
                      );
                      showToast(`Gifted +100 Coins to ${updated.length} users`);
                      setSelectedUserIds(new Set());
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="rounded-xl bg-amber-500 px-3 py-1.5 font-bold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  +100 Coins
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      const targets = usersList.filter((u) =>
                        selectedUserIds.has(u.id)
                      );
                      const updated = await Promise.all(
                        targets.map((u) =>
                          voxaApi.adminUpdateUser(u.id, { is_verified: true })
                        )
                      );
                      const byId = new Map(updated.map((u) => [u.id, u]));
                      setUsersList((prev) =>
                        prev.map((u) => byId.get(u.id) || u)
                      );
                      showToast(`Verified ${updated.length} users`);
                      setSelectedUserIds(new Set());
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="rounded-xl bg-sky-500 px-3 py-1.5 font-bold text-white hover:bg-sky-600 disabled:opacity-50"
                >
                  Verify
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Suspend ${selectedUserIds.size} selected accounts?`
                      )
                    ) {
                      return;
                    }
                    setBulkBusy(true);
                    try {
                      const targets = usersList.filter(
                        (u) =>
                          selectedUserIds.has(u.id) && u.id !== adminUser.id
                      );
                      const updated = await Promise.all(
                        targets.map((u) =>
                          voxaApi.adminUpdateUser(u.id, { is_suspended: true })
                        )
                      );
                      const byId = new Map(updated.map((u) => [u.id, u]));
                      setUsersList((prev) =>
                        prev.map((u) => byId.get(u.id) || u)
                      );
                      showToast(`Suspended ${updated.length} users`);
                      setSelectedUserIds(new Set());
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="rounded-xl bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Suspend
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedUserIds(new Set())}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center gap-3 bg-slate-50/70 px-4 py-2 text-[11px] font-bold text-slate-500">
              <input
                type="checkbox"
                checked={
                  filteredUsers.length > 0 &&
                  filteredUsers.every((u) => selectedUserIds.has(u.id))
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedUserIds(new Set(filteredUsers.map((u) => u.id)));
                  } else {
                    setSelectedUserIds(new Set());
                  }
                }}
                aria-label="Select all filtered users"
                className="h-4 w-4 accent-[#FF5A36]"
              />
              <span>Select all ({filteredUsers.length})</span>
            </div>
            {filteredUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedUserIds.has(u.id)}
                    onChange={(e) => {
                      setSelectedUserIds((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(u.id);
                        else next.delete(u.id);
                        return next;
                      });
                    }}
                    aria-label={`Select @${u.username}`}
                    className="h-4 w-4 accent-[#FF5A36] shrink-0"
                  />
                <button
                  type="button"
                  onClick={() => {
                    setInspectedUser(u);
                    setInspectedDetails(null);
                    setCustomCoinsInput(String(u.coins_balance || 0));
                    setResetPassInput("");
                    setLoadingDetails(true);
                    voxaApi
                      .adminGetUserDetails(u.id)
                      .then(setInspectedDetails)
                      .catch(() => setInspectedDetails(null))
                      .finally(() => setLoadingDetails(false));
                  }}
                  className="flex items-center gap-3 min-w-0 text-left"
                >
                  <img
                    src={
                      voxaApi.resolveMediaUrl(u.avatar_url) ||
                      `https://api.dicebear.com/9.x/glass/svg?seed=${u.username}`
                    }
                    alt={u.display_name}
                    className="h-10 w-10 rounded-full border border-slate-200 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900 hover:text-[#FF5A36]">
                        {u.display_name}
                      </span>
                      {u.is_verified && (
                        <BadgeCheck className="h-4 w-4 text-[#FF5A36] shrink-0" />
                      )}
                      {u.is_admin && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          ADMIN
                        </span>
                      )}
                      {u.is_boosted && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-[#FF5A36]">
                          <Zap className="h-2.5 w-2.5" />
                          BOOSTED
                        </span>
                      )}
                      {u.is_suspended && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-600">
                          SUSPENDED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">
                      @{u.username} · {u.coins_balance || 0} coins ·{" "}
                      {u.answered_count} answers · {u.followers_count} followers
                    </div>
                  </div>
                </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <a
                    href={`/u/${u.username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
                  >
                    <span>Profile</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await voxaApi.adminUpdateUser(u.id, {
                        coins_balance: (u.coins_balance || 0) + 100,
                      });
                      setUsersList((prev) =>
                        prev.map((x) => (x.id === u.id ? updated : x))
                      );
                      showToast(`Gifted +100 Coins to @${u.username}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <Coins className="h-3 w-3" />
                    <span>+100</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await voxaApi.adminUpdateUser(u.id, {
                        is_boosted: !u.is_boosted,
                      });
                      setUsersList((prev) =>
                        prev.map((x) => (x.id === u.id ? updated : x))
                      );
                      showToast(
                        updated.is_boosted
                          ? `Boosted @${u.username}`
                          : `Unboosted @${u.username}`
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-[#FF5A36] hover:bg-orange-100"
                  >
                    <Zap className="h-3 w-3" />
                    <span>{u.is_boosted ? "Unboost" : "Boost"}</span>
                  </button>

                  {u.id !== adminUser.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await voxaApi.adminUpdateUser(u.id, {
                          is_suspended: !u.is_suspended,
                        });
                        setUsersList((prev) =>
                          prev.map((x) => (x.id === u.id ? updated : x))
                        );
                        showToast(
                          updated.is_suspended
                            ? `Suspended @${u.username}`
                            : `Restored @${u.username}`
                        );
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        u.is_suspended
                          ? "bg-emerald-600 text-white"
                          : "border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                      }`}
                    >
                      {u.is_suspended ? "Unsuspend" : "Suspend"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL ANNOUNCEMENT BANNER, ADMIN SECURITY & TARGETED BROADCAST */}
      {activeTab === "broadcast" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-[#FF5A36]" />
                <h2 className="text-base font-black text-slate-900">
                  Global Announcement Banner
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Displays a live banner at the top of the Web app for all
                signed-in users.
              </p>

              <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerActive}
                  onChange={(e) => setBannerActive(e.target.checked)}
                  className="h-4 w-4 accent-[#FF5A36]"
                />
                <span>Banner Active (Visible to all users)</span>
              </label>

              <textarea
                rows={3}
                maxLength={240}
                value={bannerMessage}
                onChange={(e) => setBannerMessage(e.target.value)}
                placeholder="e.g. Weekend Double-Coins Event is LIVE! Answer a question to earn +50 Coins!"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-600">
                  Auto-Expire After
                </label>
                <select
                  value={bannerExpiresHours}
                  onChange={(e) => setBannerExpiresHours(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value={0}>Never (Manual off)</option>
                  <option value={6}>6 hours</option>
                  <option value={24}>24 hours</option>
                  <option value={72}>3 days</option>
                </select>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await voxaApi.adminUpdateAnnouncement(
                    bannerActive,
                    bannerMessage,
                    bannerExpiresHours
                  );
                  showToast(
                    bannerActive
                      ? bannerExpiresHours > 0
                        ? `Announcement published (expires in ${bannerExpiresHours}h)`
                        : "Live Announcement Banner published!"
                      : "Banner turned off."
                  );
                  loadControllerData(userSearch);
                }}
                className="w-full rounded-full bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
              >
                Save Announcement Banner
              </button>
            </div>

            {/* Admin Password Security Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Lock className="h-4 w-4 text-[#FF5A36]" />
                <span>Change My Admin Password</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="New admin password (6+ chars)"
                  value={myNewAdminPass}
                  onChange={(e) => setMyNewAdminPass(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900"
                />
                <button
                  type="button"
                  disabled={myNewAdminPass.length < 6}
                  onClick={async () => {
                    await voxaApi.adminResetUserPassword(
                      adminUser.id,
                      myNewAdminPass
                    );
                    setMyNewAdminPass("");
                    showToast("Admin password updated");
                  }}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
                >
                  Update
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Send className="h-5 w-5 text-[#FF5A36]" />
              <h2 className="text-base font-black text-slate-900">
                Targeted Official Broadcast Prompt
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Drops an official Que.fm prompt directly into targeted active
              creators&apos; inboxes.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Target Audience
                </label>
                <select
                  value={broadcastAudience}
                  onChange={(e) =>
                    setBroadcastAudience(
                      e.target.value as
                        | "all"
                        | "verified"
                        | "boosted"
                        | "active_streaks"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="all">All Active Users</option>
                  <option value="verified">Verified Creators Only</option>
                  <option value="boosted">Boosted Creators Only</option>
                  <option value="active_streaks">3d+ Streak Creators</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Topic Tag
                </label>
                <select
                  value={broadcastTag}
                  onChange={(e) => setBroadcastTag(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="general">general</option>
                  <option value="hot_takes">hot_takes</option>
                  <option value="late_night">late_night</option>
                  <option value="tech">tech</option>
                  <option value="music">music</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={broadcastSuperAsk}
                onChange={(e) => setBroadcastSuperAsk(e.target.checked)}
                className="h-4 w-4 accent-[#FF5A36]"
              />
              <span>Pin as VIP Highlight at top of recipients&apos; inbox</span>
            </label>

            <textarea
              rows={4}
              maxLength={300}
              value={broadcastBody}
              onChange={(e) => setBroadcastBody(e.target.value)}
              placeholder="e.g. Official Que.fm Prompt: Drop a 15-second voice note with your #1 goal for this month!"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              disabled={sendingBroadcast || broadcastBody.trim().length < 4}
              onClick={async () => {
                setSendingBroadcast(true);
                try {
                  const res = await voxaApi.adminBroadcastQuestion(
                    broadcastBody.trim(),
                    broadcastTag,
                    broadcastAudience,
                    broadcastSuperAsk
                  );
                  setBroadcastBody("");
                  showToast(res.message);
                  loadControllerData(userSearch);
                } finally {
                  setSendingBroadcast(false);
                }
              }}
              className="w-full rounded-full bg-slate-900 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-slate-800 disabled:opacity-40 transition"
            >
              {sendingBroadcast
                ? "Broadcasting..."
                : "Send Official Prompt to Audience"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: GLOBAL MODERATION QUEUE & BLOCKED KEYWORDS */}
      {activeTab === "moderation" && (
        <div className="space-y-5">
          {/* Global Blocked Keywords Manager */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Shield className="h-4 w-4 text-[#FF5A36]" />
                  <span>Global Blocked Keywords (Vibe Shield)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comma-separated words or domains blocked automatically across all user inboxes
                </p>
              </div>
              <button
                type="button"
                disabled={savingBlockedWords}
                onClick={async () => {
                  setSavingBlockedWords(true);
                  try {
                    const res = await voxaApi.updateAdminBlockedWords(
                      blockedWordsInput
                    );
                    setBlockedWordsInput(res.words);
                    showToast("Global blocked keywords saved");
                  } catch {
                    showToast("Could not save blocked keywords");
                  } finally {
                    setSavingBlockedWords(false);
                  }
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
              >
                {savingBlockedWords ? "Saving..." : "Save Keywords"}
              </button>
            </div>
            <textarea
              rows={2}
              value={blockedWordsInput}
              onChange={(e) => setBlockedWordsInput(e.target.value)}
              placeholder="e.g. scamlink.com, free crypto, spamword1, spamword2"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </section>

          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShieldAlert className="h-4 w-4 text-[#FF5A36]" />
                <span>Vibe-Shielded &amp; Muted Questions ({blockedQs.length})</span>
              </h2>
              {blockedQs.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await voxaApi.adminApproveAllBlockedQuestions();
                      setBlockedQs([]);
                      showToast(`Approved ${res.approved_count} questions to inboxes`);
                      loadControllerData(userSearch);
                    }}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    Approve All ({blockedQs.length})
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`Permanently delete all ${blockedQs.length} blocked spam questions?`)) return;
                      const res = await voxaApi.adminPurgeBlockedQuestions();
                      setBlockedQs([]);
                      showToast(`Purged ${res.deleted_count} blocked spam questions`);
                      loadControllerData(userSearch);
                    }}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                  >
                    Purge All Spam
                  </button>
                </div>
              )}
            </div>
            {blockedQs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                No blocked questions in the moderation queue.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                {blockedQs.map((q) => {
                  const isAlreadyBanned = Boolean(
                    q.sender_fingerprint &&
                      bannedFingerprints.some((b) => b.fingerprint === q.sender_fingerprint)
                  );
                  return (
                    <div
                      key={q.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-400">
                          <span className="text-[#FF5A36] font-bold">
                            To @{q.recipient_username}
                          </span>
                          <span>·</span>
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 font-bold text-rose-600">
                            {q.vibe_label.toUpperCase()}
                          </span>
                          {q.sender_fingerprint_short && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              Device #{q.sender_fingerprint_short}
                            </span>
                          )}
                          {q.vibe_reason && <span>({q.vibe_reason})</span>}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {q.body}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {q.sender_fingerprint && (
                          <button
                            type="button"
                            disabled={isAlreadyBanned}
                            onClick={async () => {
                              const entry = await voxaApi.adminBanFingerprint(
                                q.sender_fingerprint!,
                                q.vibe_reason || "Abusive anonymous spam"
                              );
                              setBannedFingerprints((prev) => [entry, ...prev]);
                              showToast(`Globally banned Device #${entry.fingerprint_short}`);
                            }}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:text-rose-600 disabled:opacity-50"
                          >
                            {isAlreadyBanned ? "Device Banned" : "Ban Device"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await voxaApi.adminApproveQuestion(q.id);
                            setBlockedQs((prev) =>
                              prev.filter((item) => item.id !== q.id)
                            );
                            showToast("Question approved and delivered to inbox");
                          }}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve to Inbox
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await voxaApi.adminDeleteQuestion(q.id);
                            setBlockedQs((prev) =>
                              prev.filter((item) => item.id !== q.id)
                            );
                            showToast("Question permanently deleted");
                          }}
                          className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Globally Banned Anonymous Devices */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
              <Ban className="h-4 w-4 text-rose-500" />
              <span>Globally Banned Anonymous Devices ({bannedFingerprints.length})</span>
            </h2>
            {bannedFingerprints.length === 0 ? (
              <p className="text-xs text-slate-400">
                No globally banned device fingerprints. Use &ldquo;Ban Device&rdquo; on any blocked question above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bannedFingerprints.map((b) => (
                  <div
                    key={b.fingerprint}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">
                        Device #{b.fingerprint_short}
                      </span>
                      <span className="ml-2 text-slate-500">
                        · {b.reason} (by @{b.banned_by})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await voxaApi.adminUnbanFingerprint(b.fingerprint);
                        setBannedFingerprints((prev) =>
                          prev.filter((item) => item.fingerprint !== b.fingerprint)
                        );
                        showToast(`Unbanned Device #${b.fingerprint_short}`);
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Unban
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: ADMIN AUDIT LOG */}
      {activeTab === "audit" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#FF5A36]" />
            <h2 className="text-sm font-bold text-slate-900">
              Platform Controller Audit Log
            </h2>
          </div>

          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No controller actions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              <div className="pb-3">
                <input
                  type="text"
                  placeholder="Filter audit logs by action, admin, or target..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
              </div>
              {auditLogs
                .filter((log) => {
                  const q = auditSearch.trim().toLowerCase();
                  if (!q) return true;
                  return `${log.admin_username} ${log.action} ${log.target} ${log.details}`
                    .toLowerCase()
                    .includes(q);
                })
                .map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-black text-slate-900">
                      @{log.admin_username}
                    </span>{" "}
                    <span className="rounded bg-orange-50 px-1.5 py-0.5 font-extrabold text-[#FF5A36]">
                      {log.action}
                    </span>{" "}
                    <span className="font-bold text-slate-700">
                      → {log.target}
                    </span>
                    {log.details && (
                      <span className="ml-2 text-slate-400">
                        ({log.details})
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VERIFICATION REQUESTS TAB */}
      {activeTab === "verifications" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
              <BadgeCheck className="h-4 w-4 text-[#FF5A36]" />
              <span>Verified Badge Requests ({verifRequests.length})</span>
            </h2>
          </div>

          {verifRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs font-bold text-slate-400">
              No verification requests yet.
            </div>
          ) : (
            <div className="space-y-3">
              {verifRequests.map((req) => (
                <div
                  key={req.user_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900">
                        {req.display_name}
                      </span>
                      <span className="text-xs font-bold text-[#FF5A36]">
                        @{req.username}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          req.status === "approved"
                            ? "bg-sky-100 text-sky-700"
                            : req.status === "rejected"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-700">
                      &ldquo;{req.reason}&rdquo;
                    </p>
                    {req.social_link && (
                      <p className="text-[11px] font-semibold text-sky-600 truncate">
                        🔗 {req.social_link}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      placeholder="Optional note to creator..."
                      value={verifNotes[req.user_id] || ""}
                      onChange={(e) =>
                        setVerifNotes((prev) => ({
                          ...prev,
                          [req.user_id]: e.target.value,
                        }))
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#FF5A36] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await voxaApi.reviewAdminVerificationRequest(
                              req.user_id,
                              "approve",
                              (verifNotes[req.user_id] || "").trim() ||
                                "Approved by Platform Controller"
                            );
                            showToast(`Approved verified badge for @${req.username}`);
                            loadControllerData();
                          } catch {
                            showToast("Could not approve request");
                          }
                        }}
                        className="rounded-full bg-sky-500 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-600 transition"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await voxaApi.reviewAdminVerificationRequest(
                              req.user_id,
                              "reject",
                              (verifNotes[req.user_id] || "").trim() ||
                                "Does not meet criteria yet"
                            );
                            showToast(`Declined request for @${req.username}`);
                            loadControllerData();
                          } catch {
                            showToast("Could not decline request");
                          }
                        }}
                        className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-extrabold text-rose-600 hover:bg-rose-100 transition"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUPPORT INQUIRIES TAB */}
      {activeTab === "inquiries" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
              <Mail className="h-4 w-4 text-[#FF5A36]" />
              <span>Guest &amp; User Inquiries ({inquiries.length})</span>
            </h2>
            <div className="flex items-center gap-1.5">
              {(["all", "open", "replied", "resolved"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setInquiryFilter(f)}
                  className={`rounded-full px-3 py-1 text-[11px] font-extrabold capitalize transition ${
                    inquiryFilter === f
                      ? "bg-[#FF5A36] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {inquiries.filter(
            (i) => inquiryFilter === "all" || i.status === inquiryFilter
          ).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs font-bold text-slate-400">
              No inquiries matching &ldquo;{inquiryFilter}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              {inquiries
                .filter(
                  (i) => inquiryFilter === "all" || i.status === inquiryFilter
                )
                .map((inq) => (
                <div
                  key={inq.tracking_code}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-black text-slate-900">
                        {inq.tracking_code}
                      </span>
                      <span className="font-extrabold text-slate-800">
                        {inq.name}
                      </span>
                      {inq.username ? (
                        <span className="font-bold text-[#FF5A36]">
                          @{inq.username}
                        </span>
                      ) : (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          Guest
                        </span>
                      )}
                      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-extrabold text-[#FF5A36]">
                        {inq.topic}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        inq.status === "open"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {inq.status}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-slate-700">
                    {inq.message}
                  </p>
                  {inq.email && (
                    <a
                      href={`mailto:${inq.email}?subject=Re: Que.fm Inquiry ${inq.tracking_code}`}
                      className="inline-block text-[11px] font-bold text-sky-600 hover:underline"
                    >
                      ✉️ {inq.email}
                    </a>
                  )}

                  {inq.admin_reply && (
                    <div className="rounded-xl border border-emerald-200 bg-white p-2.5 text-xs text-emerald-800">
                      <span className="font-black">Admin Reply: </span>
                      {inq.admin_reply}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Write official reply..."
                      value={replyDrafts[inq.tracking_code] || ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [inq.tracking_code]: e.target.value,
                        }))
                      }
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const text = (replyDrafts[inq.tracking_code] || "").trim();
                        if (text.length < 2) return;
                        try {
                          const res = await voxaApi.replyAdminInquiry(
                            inq.tracking_code,
                            text,
                            "replied"
                          );
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [inq.tracking_code]: "",
                          }));
                          showToast(
                            res.email_sent
                              ? `Replied & emailed user (${inq.tracking_code})`
                              : `Replied & saved to ticket ${inq.tracking_code}`
                          );
                          loadControllerData();
                        } catch {
                          showToast("Could not send reply");
                        }
                      }}
                      className="rounded-full bg-[#FF5A36] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#e94d2b] transition"
                    >
                      Send Reply
                    </button>
                    {inq.status !== "resolved" && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await voxaApi.replyAdminInquiry(
                              inq.tracking_code,
                              inq.admin_reply || "Marked as resolved by support.",
                              "resolved"
                            );
                            showToast(`Ticket ${inq.tracking_code} marked resolved`);
                            loadControllerData();
                          } catch {
                            showToast("Could not resolve ticket");
                          }
                        }}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REPORTED CONTENT TAB */}
      {activeTab === "reports" && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
            <Flag className="h-4 w-4 text-[#FF5A36]" />
            <span>User-Reported Q&amp;A Content ({contentReports.length})</span>
          </h2>
          {contentReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs font-bold text-slate-400">
              Clean! No reported content in the queue.
            </div>
          ) : (
            <div className="space-y-3">
              {contentReports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {rep.author_username ? (
                          <a
                            href={`/@${rep.author_username}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-[#FF5A36] hover:underline"
                          >
                            @{rep.author_username}
                          </a>
                        ) : (
                          <span className="font-mono font-bold text-slate-700">
                            {rep.answer_id.slice(0, 12)}...
                          </span>
                        )}
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                          {rep.reason}
                        </span>
                        <span className="text-slate-500">
                          · Reported by <strong>{rep.reporter}</strong>
                        </span>
                        {rep.answer_exists === false && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            Already deleted
                          </span>
                        )}
                      </div>

                      {rep.question_body && (
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 mt-2">
                          <div className="font-bold text-slate-900">
                            Q: {rep.question_body}
                          </div>
                          {rep.answer_body && (
                            <div className="text-slate-700">
                              A: {rep.answer_body}
                            </div>
                          )}
                          {rep.audio_url && (
                            <audio
                              controls
                              preload="none"
                              src={voxaApi.resolveMediaUrl(rep.audio_url) || undefined}
                              className="h-8 w-full max-w-xs"
                            />
                          )}
                          {rep.photo_url && (
                            <img
                              src={voxaApi.resolveMediaUrl(rep.photo_url) || undefined}
                              alt="Reported attachment"
                              className="max-h-36 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={`/q/${rep.answer_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-extrabold text-slate-700 hover:border-[#FF5A36]"
                      >
                        <span>View</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {rep.answer_exists !== false && (
                        <button
                          type="button"
                          onClick={async () => {
                            await voxaApi.adminDeleteAnswer(rep.answer_id).catch(() => {});
                            await voxaApi.dismissAdminReport(rep.id);
                            showToast("Reported Q&A deleted & report cleared");
                            loadControllerData();
                          }}
                          className="rounded-full bg-rose-600 px-3 py-1.5 font-extrabold text-white hover:bg-rose-700"
                        >
                          Delete Q&amp;A
                        </button>
                      )}
                      {rep.author_id && !rep.author_is_suspended && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Delete this Q&A and suspend @${rep.author_username}?`
                              )
                            ) {
                              return;
                            }
                            await voxaApi.adminDeleteAnswer(rep.answer_id).catch(() => {});
                            await voxaApi.adminUpdateUser(rep.author_id!, {
                              is_suspended: true,
                            });
                            await voxaApi.dismissAdminReport(rep.id);
                            showToast(`Deleted Q&A & suspended @${rep.author_username}`);
                            loadControllerData();
                          }}
                          className="rounded-full bg-slate-900 px-3 py-1.5 font-extrabold text-white hover:bg-slate-800"
                        >
                          Delete &amp; Suspend
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await voxaApi.dismissAdminReport(rep.id);
                          showToast("Report dismissed");
                          loadControllerData();
                        }}
                        className="rounded-full bg-slate-200 px-3 py-1.5 font-extrabold text-slate-700 hover:bg-slate-300"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

          {/* LIVE ANSWERS MODERATION TAB */}
          {activeTab === "content" && (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    All Live Answers
                  </h2>
                  <p className="text-xs text-slate-500">
                    Search and moderate any published Q&amp;A across Que.fm
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLoadLiveAnswers(answerSearch);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={answerSearch}
                    onChange={(e) => setAnswerSearch(e.target.value)}
                    placeholder="Search text or @username..."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#FF5A36] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
                  >
                    Search
                  </button>
                </form>
              </div>

              {loadingAnswers ? (
                <p className="text-xs text-slate-400 py-4">Loading live answers...</p>
              ) : liveAnswers.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No matching answers found.</p>
              ) : (
                <div className="space-y-2.5">
                  {liveAnswers.map((a) => (
                    <div
                      key={a.answer_id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <a
                            href={`/@${a.author_username}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-[#FF5A36] hover:underline"
                          >
                            @{a.author_username}
                          </a>
                          <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                            {a.answer_type}
                          </span>
                          <span>· {a.likes_count} reactions</span>
                          {typeof a.comments_count === "number" && (
                            <span>· {a.comments_count} comments</span>
                          )}
                          {a.created_at && (
                            <span>
                              · {new Date(a.created_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900">
                          Q: {a.question_body}
                        </div>
                        {a.answer_body && (
                          <div className="text-xs text-slate-700">
                            {a.answer_body}
                          </div>
                        )}
                        {a.audio_url && (
                          <audio
                            controls
                            preload="none"
                            src={voxaApi.resolveMediaUrl(a.audio_url) || undefined}
                            className="h-8 w-full max-w-xs"
                          />
                        )}
                        {a.photo_url && (
                          <img
                            src={voxaApi.resolveMediaUrl(a.photo_url) || undefined}
                            alt="Answer attachment"
                            className="max-h-32 rounded-lg border border-slate-200 object-cover"
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`/q/${a.answer_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <span>View</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm("Delete this Q&A permanently?")) return;
                            await voxaApi.adminDeleteAnswer(a.answer_id);
                            setLiveAnswers((prev) =>
                              prev.filter((x) => x.answer_id !== a.answer_id)
                            );
                            showToast("Answer deleted");
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SYSTEM HEALTH & DATA EXPORT TAB */}
          {activeTab === "system" && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      System Health &amp; Diagnostics
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live infrastructure status for Que.fm backend services
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearCache}
                      disabled={clearingCache}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
                    >
                      {clearingCache ? "Clearing..." : "Clear Backend Cache"}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportUsersCsv}
                      className="rounded-xl bg-[#FF5A36] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition"
                    >
                      Export Users CSV ({usersList.length})
                    </button>
                  </div>
                </div>

                {systemHealth ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Environment</div>
                      <div className="mt-1 text-sm font-bold text-slate-900 uppercase">
                        {systemHealth.environment}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Firebase RTDB</div>
                      <div className="mt-1 text-sm font-bold text-emerald-600">
                        {systemHealth.firebase_rtdb
                          ? `Connected (${systemHealth.firebase_project_id})`
                          : "Local SQLite"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Media Storage</div>
                      <div className="mt-1 text-sm font-bold text-slate-900 uppercase">
                        {systemHealth.media_storage_provider}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Email OTP (SMTP)</div>
                      <div
                        className={`mt-1 text-sm font-bold ${
                          systemHealth.smtp_configured
                            ? "text-emerald-600"
                            : "text-amber-600"
                        }`}
                      >
                        {systemHealth.smtp_configured ? "Configured" : "Not configured"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Session Lifetime</div>
                      <div className="mt-1 text-sm font-bold text-slate-900">
                        {systemHealth.access_token_expire_days} days
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-slate-400 font-semibold">Allowed CORS</div>
                      <div className="mt-1 truncate text-xs font-semibold text-slate-700">
                        {systemHealth.cors_origins.join(", ")}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Loading live system diagnostics...
                  </p>
                )}

                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Global System Switches
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Allow New Signups
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Control whether new users can register
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleFlag("allow_signups")}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          featureFlags.allow_signups
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {featureFlags.allow_signups ? "ON" : "OFF"}
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Maintenance Mode
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Pause public writes during maintenance
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleFlag("maintenance_mode")}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          featureFlags.maintenance_mode
                            ? "bg-rose-100 text-rose-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {featureFlags.maintenance_mode ? "ON" : "OFF"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* QUICK ADMIN JUMP PALETTE (Ctrl+K) */}
      {jumpOpen && (
        <div
          onClick={() => setJumpOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-4 pt-20 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-voxa-pop"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
              <Search className="h-4 w-4 text-[#FF5A36]" />
              <input
                type="text"
                autoFocus
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder="Jump to @username, ticket QUE-1234, or tab..."
                className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setJumpOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 p-2 text-xs">
              {(
                [
                  { id: "overview", label: "Tab: Overview" },
                  { id: "users", label: "Tab: Users" },
                  { id: "verifications", label: "Tab: Verifications" },
                  { id: "inquiries", label: "Tab: Support Inquiries" },
                  { id: "reports", label: "Tab: Reported Content" },
                  { id: "moderation", label: "Tab: Spam Queue & Banned Devices" },
                  { id: "content", label: "Tab: Live Answers" },
                  { id: "broadcast", label: "Tab: Broadcasts & Banner" },
                  { id: "audit", label: "Tab: Audit Log" },
                  { id: "system", label: "Tab: System Health" },
                ] as const
              )
                .filter((tb) =>
                  tb.label.toLowerCase().includes(jumpQuery.trim().toLowerCase())
                )
                .map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tb.id);
                      if (tb.id === "system") handleLoadSystemHealth();
                      if (tb.id === "content") handleLoadLiveAnswers();
                      setJumpOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-semibold text-slate-700 hover:bg-orange-50 hover:text-[#FF5A36]"
                  >
                    <span>{tb.label}</span>
                    <span className="text-[10px] text-slate-400">Jump</span>
                  </button>
                ))}

              {usersList
                .filter((u) => {
                  const q = jumpQuery.trim().replace(/^@/, "").toLowerCase();
                  if (!q) return false;
                  return (
                    u.username.toLowerCase().includes(q) ||
                    u.display_name.toLowerCase().includes(q)
                  );
                })
                .slice(0, 6)
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setActiveTab("users");
                      setInspectedUser(u);
                      setInspectedDetails(null);
                      setCustomCoinsInput(String(u.coins_balance || 0));
                      setResetPassInput("");
                      setLoadingDetails(true);
                      voxaApi
                        .adminGetUserDetails(u.id)
                        .then(setInspectedDetails)
                        .catch(() => setInspectedDetails(null))
                        .finally(() => setLoadingDetails(false));
                      setJumpOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-semibold text-slate-900 hover:bg-orange-50"
                  >
                    <span>
                      Inspect <strong className="text-[#FF5A36]">@{u.username}</strong> ({u.display_name})
                    </span>
                    <span className="text-[10px] text-slate-400">User</span>
                  </button>
                ))}

              {inquiries
                .filter((inq) => {
                  const q = jumpQuery.trim().toLowerCase();
                  if (!q) return false;
                  return (
                    inq.tracking_code.toLowerCase().includes(q) ||
                    inq.username.toLowerCase().includes(q) ||
                    inq.name.toLowerCase().includes(q)
                  );
                })
                .slice(0, 5)
                .map((inq) => (
                  <button
                    key={inq.tracking_code}
                    type="button"
                    onClick={() => {
                      setActiveTab("inquiries");
                      setInquiryFilter("all");
                      setJumpOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left font-semibold text-slate-900 hover:bg-orange-50"
                  >
                    <span>
                      Ticket <strong className="font-mono text-[#FF5A36]">{inq.tracking_code}</strong> · {inq.topic}
                    </span>
                    <span className="text-[10px] text-slate-400">{inq.status}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* DEEP USER INSPECTOR MODAL (Click-Outside-to-Close) */}
      {inspectedUser && (
        <div
          onClick={() => setInspectedUser(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl animate-voxa-pop space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Inspect @{inspectedUser.username}
                </h3>
                <p className="text-[11px] font-semibold text-slate-400">
                  Joined{" "}
                  {new Date(inspectedUser.created_at).toLocaleDateString()} ·
                  Views: {inspectedUser.profile_views || 0}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="inline-flex items-center gap-1 font-bold text-slate-900">
                  <span>{inspectedUser.coins_balance || 0}</span>
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                </div>
                <div className="text-[10px] text-slate-400">Coins</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="font-bold text-slate-900">
                  {inspectedUser.answered_count}
                </div>
                <div className="text-[10px] text-slate-400">Answers</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="font-bold text-slate-900">
                  {inspectedUser.followers_count}
                </div>
                <div className="text-[10px] text-slate-400">Followers</div>
              </div>
            </div>

            {/* Account Metadata & Recent Activity */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
              {loadingDetails ? (
                <div className="text-slate-400 font-medium">
                  Loading account details &amp; recent activity...
                </div>
              ) : inspectedDetails ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-700 truncate">
                      Email: <strong className="text-slate-900">{inspectedDetails.email}</strong>
                    </span>
                    <span className="rounded bg-white border border-slate-200 px-2 py-0.5 font-semibold text-slate-600">
                      Shield: {inspectedDetails.vibe_filter_level}
                    </span>
                  </div>
                  {inspectedDetails.recent_answers.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Recent Published Answers ({inspectedDetails.recent_answers.length})
                      </div>
                      {inspectedDetails.recent_answers.map((ans) => (
                        <div
                          key={ans.answer_id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-slate-800">
                              {ans.question_body}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {ans.answer_body || (ans.audio_url ? "Voice reply" : "Photo reply")}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await voxaApi.adminDeleteAnswer(ans.answer_id);
                              setInspectedDetails((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      recent_answers: prev.recent_answers.filter(
                                        (x) => x.answer_id !== ans.answer_id
                                      ),
                                    }
                                  : prev
                              );
                              showToast("Deleted answer");
                            }}
                            className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>

            {/* Direct Official Inbox Note */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                <Send className="inline h-3.5 w-3.5 mr-1 text-[#FF5A36]" />
                Send Official Note to @{inspectedUser.username}&apos;s Inbox
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Write an official admin message..."
                  value={directNoteInput}
                  onChange={(e) => setDirectNoteInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sendingDirectNote || directNoteInput.trim().length < 2}
                  onClick={async () => {
                    setSendingDirectNote(true);
                    try {
                      await voxaApi.adminSendDirectNote(
                        inspectedUser.id,
                        directNoteInput.trim()
                      );
                      setDirectNoteInput("");
                      showToast(
                        `Official note delivered to @${inspectedUser.username}'s inbox`
                      );
                    } catch {
                      showToast("Could not send official note");
                    } finally {
                      setSendingDirectNote(false);
                    }
                  }}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  {sendingDirectNote ? "Sending..." : "Send"}
                </button>
              </div>
            </div>

            {/* 1-Click Profile Sanitizer */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-700">
                Profile Sanitizer
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await voxaApi.adminSanitizeProfile(
                      inspectedUser.id,
                      { reset_avatar: true }
                    );
                    setInspectedUser(updated);
                    setUsersList((prev) =>
                      prev.map((x) => (x.id === updated.id ? updated : x))
                    );
                    showToast(`Reset @${updated.username}'s avatar`);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Reset Avatar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await voxaApi.adminSanitizeProfile(
                      inspectedUser.id,
                      { reset_cover: true }
                    );
                    setInspectedUser(updated);
                    setUsersList((prev) =>
                      prev.map((x) => (x.id === updated.id ? updated : x))
                    );
                    showToast(`Cleared @${updated.username}'s cover`);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Reset Cover
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await voxaApi.adminSanitizeProfile(
                      inspectedUser.id,
                      { clear_bio: true }
                    );
                    setInspectedUser(updated);
                    setUsersList((prev) =>
                      prev.map((x) => (x.id === updated.id ? updated : x))
                    );
                    showToast(`Cleared @${updated.username}'s bio`);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Clear Bio
                </button>
              </div>
            </div>

            {/* Custom Coins Adjustment */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Set Custom Flame Coins Balance
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={customCoinsInput}
                  onChange={(e) => setCustomCoinsInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await voxaApi.adminUpdateUser(
                      inspectedUser.id,
                      { coins_balance: Math.max(0, Number(customCoinsInput) || 0) }
                    );
                    setInspectedUser(updated);
                    setUsersList((prev) =>
                      prev.map((x) => (x.id === updated.id ? updated : x))
                    );
                    showToast(
                      `Updated @${updated.username}'s coins to ${updated.coins_balance} 🔥`
                    );
                  }}
                  className="rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white"
                >
                  Update
                </button>
              </div>
            </div>

            {/* Admin Password Reset */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                <KeyRound className="inline h-3.5 w-3.5 mr-1 text-[#FF5A36]" />
                Support Password Reset (6+ chars)
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="New temporary password"
                  value={resetPassInput}
                  onChange={(e) => setResetPassInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900"
                />
                <button
                  type="button"
                  disabled={resetPassInput.length < 6}
                  onClick={async () => {
                    await voxaApi.adminResetUserPassword(
                      inspectedUser.id,
                      resetPassInput
                    );
                    setResetPassInput("");
                    showToast(
                      `Password reset for @${inspectedUser.username}!`
                    );
                  }}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Direct Grant / Revoke Verified Badge */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-600">
                Verified Profile Badge ✓
              </span>
              <button
                type="button"
                onClick={async () => {
                  const updated = await voxaApi.adminUpdateUser(
                    inspectedUser.id,
                    { is_verified: !inspectedUser.is_verified }
                  );
                  setInspectedUser(updated);
                  setUsersList((prev) =>
                    prev.map((x) => (x.id === updated.id ? updated : x))
                  );
                  showToast(
                    updated.is_verified
                      ? `Verified badge granted to @${updated.username} ✓`
                      : `Verified badge revoked from @${updated.username}`
                  );
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  inspectedUser.is_verified
                    ? "bg-sky-100 text-sky-700 hover:bg-sky-200"
                    : "bg-sky-500 text-white hover:bg-sky-600"
                }`}
              >
                {inspectedUser.is_verified ? "✓ Verified (Revoke)" : "Grant Verified ✓"}
              </button>
            </div>

            {/* Promote / Demote Admin Role */}
            {inspectedUser.id !== adminUser.id && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-600">
                  Admin Privileges
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await voxaApi.adminUpdateUser(
                      inspectedUser.id,
                      { is_admin: !inspectedUser.is_admin }
                    );
                    setInspectedUser(updated);
                    setUsersList((prev) =>
                      prev.map((x) => (x.id === updated.id ? updated : x))
                    );
                    showToast(
                      updated.is_admin
                        ? `Promoted @${updated.username} to Admin`
                        : `Revoked Admin from @${updated.username}`
                    );
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-extrabold text-slate-800 hover:border-[#FF5A36]"
                >
                  {inspectedUser.is_admin ? "Revoke Admin" : "Promote to Admin"}
                </button>
              </div>
            )}

            {/* Permanent Delete Account */}
            {inspectedUser.id !== adminUser.id && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-rose-600">
                  Danger Zone
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Permanently delete @${inspectedUser.username}? This cannot be undone.`
                      )
                    ) {
                      return;
                    }
                    await voxaApi.adminDeleteUser(inspectedUser.id);
                    setUsersList((prev) =>
                      prev.filter((x) => x.id !== inspectedUser.id)
                    );
                    showToast(`Deleted @${inspectedUser.username}`);
                    setInspectedUser(null);
                  }}
                  className="rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition"
                >
                  Delete Account
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
