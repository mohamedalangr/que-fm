"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { voxaApi } from "@/lib/api";
import { signInWithSocialProvider } from "@/lib/firebase";

function MobileAuthBridgeInner() {
  const searchParams = useSearchParams();
  const provider =
    searchParams.get("provider") === "facebook" ? "facebook" : "google";
  const [status, setStatus] = useState<string>(
    `Tap below to continue with ${provider === "google" ? "Google" : "Facebook"}`
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const startAuth = async () => {
    setBusy(true);
    setError(null);
    setStatus("Opening secure sign-in...");
    try {
      const idToken = await signInWithSocialProvider(provider);
      setStatus("Completing Voxa sign-in...");
      const res = await voxaApi.socialLogin(idToken);
      const redirectUrl = `voxa://auth?token=${encodeURIComponent(
        res.access_token
      )}`;
      setStatus("Redirecting back to Voxa app...");
      window.location.href = redirectUrl;
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not complete social sign-in"
      );
      setStatus("Sign-in cancelled or failed");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    // Attempt automatic popup; if mobile browser blocks auto-popup, user can tap the button
    startAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-lg space-y-4">
        <div className="text-2xl font-black text-slate-900">
          voxa<span className="text-[#FF5A36]">.fm</span>
        </div>
        <p className="text-xs font-bold text-slate-500">{status}</p>
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={startAuth}
          className={`w-full rounded-full py-3 text-sm font-extrabold text-white shadow-sm transition ${
            provider === "facebook"
              ? "bg-[#1877F2] hover:bg-[#166FE5]"
              : "bg-[#FF5A36] hover:bg-[#e94d2b]"
          }`}
        >
          {busy
            ? "Signing in..."
            : `Continue with ${provider === "google" ? "Google" : "Facebook"}`}
        </button>
      </div>
    </div>
  );
}

export default function MobileAuthBridgePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs font-bold text-slate-400">
          Loading Voxa Sign-In...
        </div>
      }
    >
      <MobileAuthBridgeInner />
    </Suspense>
  );
}
