"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserPublicProfile } from "@voxa/shared";
import { Eye, Inbox, Plus, Settings, User } from "lucide-react";
import { AUTH_USER_KEY } from "@/lib/api";
import { AskComposerModal } from "./AskComposerModal";

export function BottomNavBar() {
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [askModalOpen, setAskModalOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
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
    sync();
    window.addEventListener("voxa-auth-change", sync);
    return () => window.removeEventListener("voxa-auth-change", sync);
  }, []);

  const profileHref = currentUser ? `/u/${currentUser.username}` : "/login";

  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup"
  ) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-around px-4 py-2">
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
            <span>Wall</span>
          </Link>

          {/* Inbox */}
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
              {currentUser && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF3B5C] px-1 text-[9px] font-black text-white">
                  3
                </span>
              )}
            </div>
            <span>Inbox</span>
          </Link>

          {/* Center Floating Coral '+' Button */}
          <button
            type="button"
            onClick={() => setAskModalOpen(true)}
            aria-label="Ask a question"
            className="-mt-6 flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-tr from-[#FF3B5C] to-[#FF7A36] p-3.5 text-white shadow-lg shadow-[#FF5A36]/35 hover:scale-105 active:scale-95 transition"
          >
            <Plus className="h-6 w-6 stroke-[2.5]" />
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
            <span>{currentUser ? "My Profile" : "Log in"}</span>
          </Link>

          {/* Settings */}
          <Link
            href="/settings"
            className={`flex flex-col items-center gap-0.5 text-[11px] font-bold ${
              pathname?.startsWith("/settings")
                ? "text-[#FF5A36]"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <Settings className="h-5 w-5" />
            <span>Settings</span>
          </Link>
        </div>
      </div>

      <AskComposerModal
        isOpen={askModalOpen}
        onClose={() => setAskModalOpen(false)}
        recipientUsername={currentUser?.username || "layla"}
        recipientDisplayName={currentUser?.display_name || "Layla Al-Mansoor"}
        recipientAvatar={currentUser?.avatar_url}
      />
    </>
  );
}
