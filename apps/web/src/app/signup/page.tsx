"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  MessageCircleQuestion,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import { getStoredToken, setStoredAuth, voxaApi } from "@/lib/api";
import {
  consumeSocialRedirectResult,
  signInWithSocialProvider,
} from "@/lib/firebase";
import { useVoxaLang } from "@/lib/i18n";

export default function StandaloneSignupPage() {
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [refCode, setRefCode] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    consumeSocialRedirectResult().then(async (idToken) => {
      if (!idToken) return;
      setLoading(true);
      try {
        const res = await voxaApi.socialLogin(idToken);
        setStoredAuth(res.access_token, res.user);
        router.push("/inbox");
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not complete social sign-up"
        );
      } finally {
        setLoading(false);
      }
    });
  }, [router]);
  const [availability, setAvailability] = useState<{
    username: string;
    available: boolean;
    reason: string;
  } | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      router.replace("/wall");
      return;
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const prefill = params.get("username");
      if (prefill) {
        setUsername(prefill);
        setDisplayName(prefill.charAt(0).toUpperCase() + prefill.slice(1));
      }
      const ref = params.get("ref");
      if (ref) {
        setRefCode(ref.trim().replace(/^@/, "").toLowerCase());
      }
    }
  }, []);

  useEffect(() => {
    const cleaned = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");
    if (cleaned.length < 3) {
      setAvailability(null);
      return;
    }
    const timer = setTimeout(() => {
      voxaApi
        .checkUsernameAvailability(cleaned)
        .then(setAvailability)
        .catch(() => setAvailability(null));
    }, 220);
    return () => clearTimeout(timer);
  }, [username]);

  const handleSocialSignup = async (provider: "google" | "facebook") => {
    setLoading(true);
    setError(null);
    try {
      const idToken = await signInWithSocialProvider(provider);
      const preferred = username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "");
      const res = await voxaApi.socialLogin(
        idToken,
        preferred.length >= 3 ? preferred : undefined
      );
      setStoredAuth(res.access_token, res.user);
      router.push("/inbox");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not sign up with ${provider}`
      );
    } finally {
      setLoading(false);
    }
  };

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
          lang === "ar"
            ? "يجب أن يكون اسم المستخدم 3 أحرف أو أرقام على الأقل (مثال: omar_99)."
            : "Username must be at least 3 letters or numbers (e.g. omar_99)."
        );
      }

      const res = await voxaApi.register({
        username: cleanUname,
        display_name: displayName.trim() || cleanUname,
        email: email.trim() || `${cleanUname}@que.fm`,
        password,
        referred_by: refCode || undefined,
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
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHome}</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-black text-slate-700"
          >
            {lang === "en" ? "عربي" : "EN"}
          </button>
          <Link href="/" className="flex items-center gap-1.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF5A36] text-white">
              <MessageCircleQuestion className="h-4 w-4" />
            </div>
            <span className="text-lg font-black text-slate-900">
              que<span className="text-[#FF5A36]">.fm</span>
            </span>
          </Link>
        </div>
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
        {/* Que.fm Midnight Hero Strip */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F172A] px-6 py-6 text-center text-white">
          <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-[#FF5A36]/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="relative space-y-1.5">
            <span className="inline-block rounded-md bg-[#FF5A36] px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-white">
              {lang === "ar" ? "اسأل. جاوب. بصوتك." : "ASK. VOICE. REPEAT."}
            </span>
            <div>
              <span className="inline-block rounded-md bg-white/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-orange-200">
                {lang === "ar" ? "بشكل مجهول." : "ANONYMOUSLY."}
              </span>
            </div>
          </div>
        </div>

        <div className="p-7 sm:p-8">
        <h1 className="text-2xl font-black text-slate-900 mb-1">
          {t.createAccountTitle}
        </h1>
        <p className="text-xs text-slate-500 mb-5">
          {t.createAccountSubtitle}
        </p>

        {/* Google & Facebook 1-Tap Sign-Up */}
        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocialSignup("google")}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition"
          >
            Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocialSignup("facebook")}
            className="inline-flex items-center justify-center rounded-xl bg-[#1877F2] py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-[#166FE5] transition"
          >
            Facebook
          </button>
        </div>

        <div className="relative mb-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-[10px] font-bold uppercase tracking-wider">
            <span className="bg-white px-2.5 text-slate-400">
              {lang === "ar"
                ? "أو أنشئ حساباً بالبريد الإلكتروني"
                : "or create with email"}
            </span>
          </div>
        </div>

        {/* Live Handle Preview + Availability Status */}
        <div className="mb-5 rounded-2xl border border-orange-200 bg-orange-50/70 px-4 py-2.5 text-center">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t.yourPersonalLink}
          </div>
          <div className="text-sm font-black text-slate-900" dir="ltr">
            que.fm/<span className="text-[#FF5A36]">@{previewHandle}</span>
          </div>
          {availability && (
            <div
              className={`mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold ${
                availability.available ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {availability.available ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {lang === "ar" ? "متاح للحجز!" : "Username is available!"}
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{availability.reason}</span>
                </>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSignup} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t.usernameLabel}
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder={lang === "ar" ? "مثال: omar" : "e.g. omar"}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t.displayNameLabel}
            </label>
            <input
              type="text"
              required
              placeholder={lang === "ar" ? "مثال: عمر الحربي" : "e.g. Omar Al-Harbi"}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t.emailLabel}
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
              {t.password}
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
            <span>{t.starterBonusNote}</span>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (availability !== null && !availability.available)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] disabled:opacity-40 transition"
          >
            <UserPlus className="h-4 w-4" />
            <span>{loading ? "..." : t.signup}</span>
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500">
          {t.alreadyHaveAccount}{" "}
          <Link
            href="/login"
            className="font-extrabold text-[#FF5A36] hover:underline"
          >
            {t.login}
          </Link>
        </div>
        </div>
      </div>
    </div>
  );
}
