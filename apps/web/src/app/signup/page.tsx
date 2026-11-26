"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MessageCircleQuestion,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { setStoredAuth, voxaApi } from "@/lib/api";

export default function StandaloneSignupPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const prefill = params.get("username");
      if (prefill) {
        setUsername(prefill);
        setDisplayName(prefill.charAt(0).toUpperCase() + prefill.slice(1));
      }
    }
  }, []);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const cleanUname = username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "");
      if (cleanUname.length < 3) {
        throw new Error(
          "Username must be at least 3 letters or numbers (e.g. omar_99)."
        );
      }

      const res = await voxaApi.register({
        username: cleanUname,
        display_name: displayName.trim() || cleanUname,
        email: email.trim() || `${cleanUname}@voxa.fm`,
        password,
      });
      setStoredAuth(res.access_token, res.user);
      router.push("/inbox");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setLoading(false);
    }
  };

  const previewHandle =
    username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "") || "yourname";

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

      {/* Standalone Sign Up Card */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-lg">
        <h1 className="text-2xl font-black text-slate-900 mb-1">
          Create your account
        </h1>
        <p className="text-xs text-slate-500 mb-5">
          Claim your personal Q&A link and start receiving anonymous questions.
        </p>

        {/* Live Handle Preview */}
        <div className="mb-5 rounded-2xl border border-orange-200 bg-orange-50/70 px-4 py-2.5 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Your Personal Q&A Link
          </div>
          <div className="text-sm font-black text-slate-900">
            voxa.fm/<span className="text-[#FF5A36]">@{previewHandle}</span>
          </div>
        </div>

        <form onSubmit={handleSignup} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Username
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. omar"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Display Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Omar Al-Harbi"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Password (6+ characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200/80 px-3 py-2 text-[11px] font-semibold text-emerald-800">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              Includes 3 instant starter questions + 150 🔥 Flame Coins!
            </span>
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
            <UserPlus className="h-4 w-4" />
            <span>{loading ? "Creating account..." : "Sign up"}</span>
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-extrabold text-[#FF5A36] hover:underline"
          >
            Log in
          </Link>
        </div>
      </div>
    </div>
  );
}
