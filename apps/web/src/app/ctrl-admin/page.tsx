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
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  Lock,
  LogOut,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import {
  clearStoredAuth,
  getStoredToken,
  setStoredAuth,
  voxaApi,
} from "@/lib/api";

export default function CtrlAdminPortalPage() {
  const [adminUser, setAdminUser] = useState<UserPublicProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loginUsername, setLoginUsername] = useState("voxa_admin");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    "overview" | "users" | "moderation"
  >("overview");
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [usersList, setUsersList] = useState<UserPublicProfile[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [blockedQs, setBlockedQs] = useState<AdminModerationQuestionItem[]>([]);
  const [recentAnswers, setRecentAnswers] = useState<QACardItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadControllerData = async (search = userSearch) => {
    try {
      const [ov, us, mod] = await Promise.all([
        voxaApi.adminGetOverview(),
        voxaApi.adminListUsers(search),
        voxaApi.adminGetModeration(),
      ]);
      setOverview(ov);
      setUsersList(us);
      setBlockedQs(mod.blocked_questions);
      setRecentAnswers(mod.recent_answers);
    } catch {
      // ignore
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

  if (checkingAuth) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-xs font-bold text-slate-400">
        Verifying Platform Controller session...
      </div>
    );
  }

  // Separate Standalone Admin Login Gate (No regular user navbar or links)
  if (!adminUser) {
    return (
      <div className="mx-auto flex min-h-[82vh] max-w-md flex-col justify-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl animate-voxa-pop">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
            <Shield className="h-6 w-6 text-[#FF5A36]" />
          </div>

          <h1 className="text-center text-2xl font-black text-slate-900">
            Voxa Platform Controller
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

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Standalone Controller Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-slate-900 px-6 py-4 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF5A36] text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight">
              voxa<span className="text-[#FF5A36]">.fm</span> • Platform
              Controller
            </h1>
            <p className="text-[11px] font-semibold text-slate-400">
              Signed in as @{adminUser.username} (Administrator)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            clearStoredAuth();
            setAdminUser(null);
            setLoginPassword("");
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-600 hover:border-rose-600 transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out Controller</span>
        </button>
      </header>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "overview", label: "📊 Platform Overview" },
            { id: "users", label: `👥 Users Controller (${usersList.length})` },
            {
              id: "moderation",
              label: `🛡️ Moderation Queue (${blockedQs.length})`,
            },
          ] as const
        ).map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => setActiveTab(tb.id)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold transition ${
              activeTab === tb.id
                ? "bg-[#FF5A36] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:border-[#FF5A36]"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW KPIs */}
      {activeTab === "overview" && overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {[
            { label: "Total Users", value: overview.total_users, icon: Users },
            {
              label: "Total Questions",
              value: overview.total_questions,
              icon: Activity,
            },
            {
              label: "Published Answers",
              value: overview.total_answers,
              icon: CheckCircle2,
            },
            {
              label: "Pending Inbox Qs",
              value: overview.pending_questions,
              icon: Zap,
            },
            {
              label: "Blocked Spam / Muted",
              value: overview.blocked_questions,
              icon: ShieldAlert,
            },
            {
              label: "VIP Super Asks",
              value: overview.super_asks,
              icon: Crown,
            },
            {
              label: "15s Voice Replies",
              value: overview.voice_answers,
              icon: Activity,
            },
            {
              label: "Boosted Creators",
              value: overview.boosted_creators,
              icon: Zap,
            },
            {
              label: "Suspended Accounts",
              value: overview.suspended_users,
              icon: Ban,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                <stat.icon className="h-3.5 w-3.5 text-[#FF5A36]" />
                <span>{stat.label}</span>
              </div>
              <div className="mt-1.5 text-2xl font-black text-slate-900">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: USERS CONTROLLER */}
      {activeTab === "users" && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search accounts by @username or display name..."
              className="w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-xs font-semibold text-slate-900 focus:border-[#FF5A36] focus:outline-none"
            />
          </div>

          <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {usersList.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={
                      voxaApi.resolveMediaUrl(u.avatar_url) ||
                      `https://api.dicebear.com/9.x/glass/svg?seed=${u.username}`
                    }
                    alt={u.display_name}
                    className="h-11 w-11 rounded-full border border-slate-200 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-black text-slate-900">
                        {u.display_name}
                      </span>
                      {u.is_admin && (
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-black text-white">
                          ADMIN
                        </span>
                      )}
                      {u.is_boosted && (
                        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[9px] font-black text-[#FF5A36]">
                          ⚡ VIP
                        </span>
                      )}
                      {u.is_suspended && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-black text-rose-600">
                          SUSPENDED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      @{u.username} • {u.coins_balance || 0} 🔥 •{" "}
                      {u.answered_count} answers • {u.followers_count} followers
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await voxaApi.adminUpdateUser(u.id, {
                        coins_balance: (u.coins_balance || 0) + 100,
                      });
                      setUsersList((prev) =>
                        prev.map((x) => (x.id === u.id ? updated : x))
                      );
                      showToast(`Gifted +100 🔥 Coins to @${u.username}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100"
                  >
                    <Coins className="h-3 w-3" />
                    <span>+100 🔥</span>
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
                    className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-extrabold text-[#FF5A36] hover:bg-orange-100"
                  >
                    {u.is_boosted ? "Unboost" : "⚡ Boost"}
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
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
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

      {/* TAB 3: GLOBAL MODERATION QUEUE */}
      {activeTab === "moderation" && (
        <div className="space-y-6">
          <section className="space-y-2.5">
            <h2 className="text-sm font-black text-slate-900">
              🛡️ Vibe-Shielded &amp; Muted Questions ({blockedQs.length})
            </h2>
            {blockedQs.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                No blocked questions in the moderation queue.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                {blockedQs.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                        <span className="text-[#FF5A36]">
                          To @{q.recipient_username}
                        </span>
                        <span>•</span>
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-600">
                          {q.vibe_label.toUpperCase()}
                        </span>
                        {q.vibe_reason && <span>({q.vibe_reason})</span>}
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900">
                        {q.body}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await voxaApi.adminApproveQuestion(q.id);
                          setBlockedQs((prev) =>
                            prev.filter((item) => item.id !== q.id)
                          );
                          showToast("Question approved and delivered to inbox!");
                        }}
                        className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await voxaApi.adminDeleteQuestion(q.id);
                          setBlockedQs((prev) =>
                            prev.filter((item) => item.id !== q.id)
                          );
                          showToast("Question permanently deleted.");
                        }}
                        className="rounded-full border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h2 className="text-sm font-black text-slate-900">
              📝 Recent Published Q&amp;As Across Platform
            </h2>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              {recentAnswers.map((ans) => (
                <div
                  key={ans.answer_id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-[#FF5A36]">
                      @{ans.author.username} answered:
                    </div>
                    <p className="text-xs font-extrabold text-slate-900">
                      {ans.question_body}
                    </p>
                    {ans.text_body && (
                      <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                        {ans.text_body}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await voxaApi.adminDeleteAnswer(ans.answer_id);
                      setRecentAnswers((prev) =>
                        prev.filter((a) => a.answer_id !== ans.answer_id)
                      );
                      showToast("Answer removed by Platform Controller.");
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
