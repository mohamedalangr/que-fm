"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogIn, MessageCircleQuestion } from "lucide-react";
import { setStoredAuth, voxaApi } from "@/lib/api";

export default function StandaloneLoginPage() {
  const router = useRouter();
  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await voxaApi.login(usernameOrEmail, password);
      setStoredAuth(res.access_token, res.user);
      router.push("/wall");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async (demoUser: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await voxaApi.login(demoUser, "voxa2026");
      setStoredAuth(res.access_token, res.user);
      router.push("/wall");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col justify-center mx-auto max-w-md py-8">
      {/* Simple Top Back-to-Landing Link */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <Link href="/" className="flex items-center gap-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF5A36] text-white">
            <MessageCircleQuestion className="h-4 w-4" />
          </div>
          <span className="text-lg font-black text-slate-900">
            voxa<span className="text-[#FF5A36]">.fm</span>
          </span>
        </Link>
      </div>

      {/* Standalone Login Card */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-lg">
        <h1 className="text-2xl font-black text-slate-900 mb-1">Log in</h1>
        <p className="text-xs text-slate-500 mb-6">
          Welcome back! Enter your username or email to access your inbox.
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Username or Email
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. layla or layla@voxa.app"
              value={usernameOrEmail}
              onChange={(e) => setUsernameOrEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] transition"
          >
            <LogIn className="h-4 w-4" />
            <span>{loading ? "Logging in..." : "Log in"}</span>
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500">
          Don&apos;t have an account yet?{" "}
          <Link
            href="/signup"
            className="font-extrabold text-[#FF5A36] hover:underline"
          >
            Sign up
          </Link>
        </div>

        {/* Optional Quick Demo Account Logins for Local Testing */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-400 text-center mb-2.5">
            Quick Demo Account Login:
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["layla", "zaid", "noor"] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleQuickDemoLogin(u)}
                className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:bg-orange-50 hover:text-[#FF5A36] transition"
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
