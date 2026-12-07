"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, LogIn, MessageCircleQuestion } from "lucide-react";
import { getStoredToken, setStoredAuth, voxaApi } from "@/lib/api";
import {
  consumeSocialRedirectResult,
  signInWithSocialProvider,
} from "@/lib/firebase";
import { useVoxaLang } from "@/lib/i18n";

export default function StandaloneLoginPage() {
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const isAr = lang === "ar";
  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    consumeSocialRedirectResult().then(async (idToken) => {
      if (!idToken) return;
      setLoading(true);
      try {
        const res = await voxaApi.socialLogin(idToken);
        setStoredAuth(res.access_token, res.user);
        router.push("/wall");
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not complete social sign-in"
        );
      } finally {
        setLoading(false);
      }
    });
  }, [router]);

  // Forgot Password (6-digit email OTP) state
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetIdent, setResetIdent] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      router.replace("/wall");
    }
  }, [router]);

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

  const handleSocialLogin = async (provider: "google" | "facebook") => {
    setLoading(true);
    setError(null);
    try {
      const idToken = await signInWithSocialProvider(provider);
      const res = await voxaApi.socialLogin(idToken);
      setStoredAuth(res.access_token, res.user);
      router.push("/wall");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not sign in with ${provider}`
      );
    } finally {
      setLoading(false);
    }
  };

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

      <div
        dir={isAr ? "rtl" : "ltr"}
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg"
      >
        {/* Que.fm Midnight Hero Strip */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F172A] px-6 py-6 text-center text-white">
          <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-[#FF5A36]/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="relative space-y-1.5">
            <span className="inline-block rounded-md bg-[#FF5A36] px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-white">
              {isAr ? "اسأل. جاوب. بصوتك." : "ASK. VOICE. REPEAT."}
            </span>
            <div>
              <span className="inline-block rounded-md bg-white/15 px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-orange-200">
                {isAr ? "بشكل مجهول." : "ANONYMOUSLY."}
              </span>
            </div>
          </div>
        </div>

        <div className="p-7 sm:p-8">
        <h1 className="text-2xl font-black text-slate-900 mb-1">
          {forgotMode
            ? isAr
              ? "استعادة كلمة المرور"
              : "Reset Password"
            : t.login}
        </h1>
        <p className="text-xs text-slate-500 mb-5">
          {forgotMode
            ? isAr
              ? "أدخل بريدك الإلكتروني أو اسم المستخدم لتصلك رسالة برمز من 6 أرقام."
              : "Enter your username or email to receive a 6-digit reset code."
            : t.loginSubtitle}
        </p>

        {forgotMode ? (
          <div className="space-y-4">
            {resetStep === "request" ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoading(true);
                  setError(null);
                  setResetMessage(null);
                  try {
                    const res = await voxaApi.requestPasswordReset(resetIdent);
                    setResetMessage(res.message);
                    setResetStep("confirm");
                  } catch (err: unknown) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : isAr
                        ? "تعذر إرسال رمز الاستعادة."
                        : "Could not send reset code."
                    );
                  } finally {
                    setLoading(false);
                  }
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.usernameOrEmail}
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder={
                      isAr ? "اسم المستخدم أو البريد الإلكتروني" : "Username or email"
                    }
                    value={resetIdent}
                    onChange={(e) => setResetIdent(e.target.value)}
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
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {loading
                      ? "..."
                      : isAr
                      ? "إرسال رمز التحقق (6 أرقام)"
                      : "Send 6-Digit Reset Code"}
                  </span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoading(true);
                  setError(null);
                  try {
                    const res = await voxaApi.confirmPasswordReset(
                      resetIdent,
                      resetCode,
                      resetNewPassword
                    );
                    setUsernameOrEmail(resetIdent);
                    setPassword("");
                    setForgotMode(false);
                    setResetStep("request");
                    setResetCode("");
                    setResetNewPassword("");
                    setResetMessage(res.message);
                  } catch (err: unknown) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : isAr
                        ? "تعذر تعيين كلمة المرور."
                        : "Could not reset password."
                    );
                  } finally {
                    setLoading(false);
                  }
                }}
                className="space-y-3.5"
              >
                {resetMessage && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                    {resetMessage}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? "رمز التحقق (6 أرقام)" : "6-Digit Reset Code"}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="123456"
                    value={resetCode}
                    onChange={(e) =>
                      setResetCode(e.target.value.replace(/\D/g, ""))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-base font-bold tracking-widest text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr
                      ? "كلمة المرور الجديدة (6 أحرف فأكثر)"
                      : "New Password (6+ chars)"}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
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
                  disabled={loading || resetCode.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] py-3.5 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#e94d2b] disabled:opacity-50 transition"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {loading
                      ? "..."
                      : isAr
                      ? "تعيين كلمة المرور الجديدة"
                      : "Reset Password"}
                  </span>
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setResetStep("request");
                setError(null);
              }}
              className="w-full text-center text-xs font-bold text-slate-500 hover:text-[#FF5A36] transition"
            >
              {isAr ? "← العودة إلى تسجيل الدخول" : "← Back to Log in"}
            </button>
          </div>
        ) : (
          <>
            {/* Google & Facebook Social Sign-In */}
            <div className="grid grid-cols-2 gap-2.5 mb-5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSocialLogin("google")}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition"
              >
                Google
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSocialLogin("facebook")}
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
                  {isAr ? "أو باسم المستخدم / البريد" : "or with username / email"}
                </span>
              </div>
            </div>

            {resetMessage && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                {resetMessage}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.usernameOrEmail}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder={
                    isAr ? "اسم المستخدم أو البريد الإلكتروني" : "Username or email"
                  }
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    {t.password}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setResetStep("request");
                      setResetIdent(usernameOrEmail);
                      setError(null);
                      setResetMessage(null);
                    }}
                    className="text-[11px] font-bold text-[#FF5A36] hover:underline"
                  >
                    {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                  </button>
                </div>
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
                <span>{loading ? "..." : t.login}</span>
              </button>
            </form>

            <div className="mt-6 text-center text-xs text-slate-500">
              {t.dontHaveAccount}{" "}
              <Link
                href="/signup"
                className="font-extrabold text-[#FF5A36] hover:underline"
              >
                {t.signup}
              </Link>
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
