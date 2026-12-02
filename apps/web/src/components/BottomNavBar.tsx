"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserPublicProfile } from "@voxa/shared";
import { Eye, Inbox, Plus, User, Users } from "lucide-react";
import { AUTH_USER_KEY, getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { AskComposerModal } from "./AskComposerModal";

export function BottomNavBar() {
  const pathname = usePathname();
  const { lang, t } = useVoxaLang();
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [askModalOpen, setAskModalOpen] = useState(false);

  const sync = async () => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (raw) {
      try {
        const parsed: UserPublicProfile = JSON.parse(raw);
        setCurrentUser(parsed);
        if (typeof parsed.pending_inbox_count === "number") {
          setPendingCount(parsed.pending_inbox_count);
        }
      } catch {
        setCurrentUser(null);
      }
    } else {
      setCurrentUser(null);
      setPendingCount(0);
    }

    if (getStoredToken()) {
      try {
        const freshMe = await voxaApi.getMe();
        setCurrentUser(freshMe);
        setPendingCount(freshMe.pending_inbox_count ?? 0);
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(freshMe));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    sync();
    window.addEventListener("voxa-auth-change", sync);
    window.addEventListener("voxa-inbox-change", sync);
    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible" && getStoredToken()) {
        sync();
      }
    }, 30000);
    return () => {
      window.removeEventListener("voxa-auth-change", sync);
      window.removeEventListener("voxa-inbox-change", sync);
      window.clearInterval(pollId);
    };
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title =
      currentUser && pendingCount > 0
        ? `(${pendingCount}) Que.fm`
        : "Que.fm — Ask. Voice. Repeat. Anonymously.";
  }, [currentUser, pendingCount]);

  const profileHref = currentUser ? `/u/${currentUser.username}` : "/login";

  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname?.startsWith("/ctrl-admin")
  ) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-md items-center justify-around px-3 sm:px-4 py-2">
          {/* Wall */}
          <Link
            href="/wall"
            className={`flex flex-col items-center gap-0.5 text-[11px] font-bold ${
              pathname === "/wall"
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <Eye className="h-5 w-5" />
            <span>{t.wall}</span>
            {pathname === "/wall" && (
              <span className="h-1 w-4 rounded-full bg-[#FF5A36]" />
            )}
          </Link>

          {/* Inbox with Real Live Pending Count Badge */}
          <Link
            href="/inbox"
            className={`relative flex flex-col items-center gap-0.5 text-[11px] font-bold ${
              pathname?.startsWith("/inbox")
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <div className="relative">
              <Inbox className="h-5 w-5" />
              {currentUser && pendingCount > 0 && (
                <span className="absolute -right-2.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF3B5C] px-1 text-[9px] font-black text-white shadow-xs">
                  {pendingCount}
                </span>
              )}
            </div>
            <span>{t.inbox}</span>
            {pathname?.startsWith("/inbox") && (
              <span className="h-1 w-4 rounded-full bg-[#FF5A36]" />
            )}
          </Link>

          {/* Center Floating '+' Button */}
          <button
            type="button"
            onClick={() => setAskModalOpen(true)}
            aria-label="Ask a question"
            style={{ backgroundColor: "var(--que-accent, #FF5A36)" }}
            className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-md shadow-slate-900/15 hover:opacity-95 active:scale-95 transition"
          >
            <Plus className="h-5 w-5 stroke-[2.5]" />
          </button>

          {/* Profile */}
          <Link
            href={profileHref}
            className={`flex flex-col items-center gap-0.5 text-[11px] font-bold ${
              pathname?.startsWith("/u/")
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <User className="h-5 w-5" />
            <span>{currentUser ? t.myProfile : t.login}</span>
          </Link>

          {/* Following */}
          <Link
            href="/following"
            className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${
              pathname?.startsWith("/following")
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <Users className="h-5 w-5" />
            <span>{lang === "ar" ? "المتابَعون" : "Following"}</span>
            {pathname?.startsWith("/following") && (
              <span className="h-1 w-4 rounded-full bg-[#FF5A36]" />
            )}
          </Link>
        </div>
      </div>

      <AskComposerModal
        isOpen={askModalOpen}
        onClose={() => setAskModalOpen(false)}
        recipientUsername={currentUser?.username}
        recipientDisplayName={currentUser?.display_name}
        recipientAvatar={currentUser?.avatar_url}
        allowRecipientPicker={true}
        onSentSuccess={() => {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("voxa-inbox-change"));
          }
        }}
      />
    </>
  );
}
