"use client";

import React, { useEffect, useState } from "react";
import { UserPublicProfile } from "@voxa/shared";
import { Check, Copy, X } from "lucide-react";
import { AUTH_USER_KEY, getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import {
  QUE_ACCENT_PALETTES,
  applyAccentTheme,
  getStoredAccentTheme,
} from "@/lib/theme";
import { WallView } from "@/components/WallView";
import { WeeklyRecapModal } from "@/components/WeeklyRecapModal";

const WELCOME_DISMISSED_KEY = "que_welcome_card_dismissed";

export default function DedicatedWallPage() {
  const { lang } = useVoxaLang();
  const [user, setUser] = useState<UserPublicProfile | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [copied, setCopied] = useState(false);
  const [accent, setAccent] = useState("#FF5A36");
  const [recapOpen, setRecapOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setAccent(getStoredAccentTheme());
    const alreadyDismissed =
      window.localStorage.getItem(WELCOME_DISMISSED_KEY) === "1";
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (raw && !alreadyDismissed) {
      try {
        setUser(JSON.parse(raw));
        setDismissed(false);
      } catch {
        setDismissed(true);
      }
    }
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(WELCOME_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handleCopyLink = () => {
    if (!user || typeof window === "undefined") return;
    const url = `${window.location.origin}/u/${user.username}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePickColor = async (hex: string) => {
    setAccent(hex);
    applyAccentTheme(hex);
    if (getStoredToken()) {
      try {
        const updated = await voxaApi.updateProfile({ accent_color: hex });
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
        setUser(updated);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="space-y-4">
      {!dismissed && user && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900">
                {lang === "ar"
                  ? `أهلاً بك في Que.fm، ${user.display_name.split(" ")[0]}`
                  : `Welcome to Que.fm, ${user.display_name.split(" ")[0]}`}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === "ar"
                  ? "شارك رابطك لاستقبال الأسئلة، واختر لون تطبيقك المفضل."
                  : "Share your link to start getting questions, and pick your app color."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss welcome card"
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                style={{ backgroundColor: "var(--que-accent, #FF5A36)" }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {lang === "ar"
                        ? `تم النسخ que.fm/@${user.username}`
                        : `Copied que.fm/@${user.username}`}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{lang === "ar" ? "نسخ رابطي" : "Copy my link"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRecapOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                <span>{lang === "ar" ? "ملخصي الأسبوعي" : "My Recap Card"}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 me-1">
                {lang === "ar" ? "لون التطبيق:" : "App Color:"}
              </span>
              {QUE_ACCENT_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.name}
                  onClick={() => handlePickColor(p.hex)}
                  style={{ backgroundColor: p.hex }}
                  className={`h-5 w-5 rounded-full transition hover:scale-110 ${
                    accent.toLowerCase() === p.hex.toLowerCase()
                      ? "ring-2 ring-offset-2 ring-slate-900 scale-110"
                      : "opacity-80 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      <WallView />

      <WeeklyRecapModal
        isOpen={recapOpen}
        onClose={() => setRecapOpen(false)}
        user={user}
      />
    </div>
  );
}
