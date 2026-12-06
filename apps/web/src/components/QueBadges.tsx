"use client";

import React from "react";
import { UserPublicProfile } from "@voxa/shared";
import {
  Award,
  Flame,
  Heart,
  MessageCircle,
  ShieldCheck,
  Star,
  Zap,
} from "lucide-react";

/**
 * Signature Que.fm Verified Seal — custom 8-point scalloped rosette in Flame Coral (#FF5A36).
 */
export function VerifiedBadge({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dim =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <span
      title="Verified on Que.fm"
      aria-label="Verified on Que.fm"
      className={`inline-flex shrink-0 items-center justify-center ${dim} ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full drop-shadow-2xs"
      >
        {/* 8-point scalloped Que.fm seal */}
        <path
          d="M12 1.75L14.65 3.65L17.9 3.35L19.05 6.4L21.85 8.1L21.15 11.3L22.25 14.35L19.85 16.6L19.25 19.8L16.05 20.4L13.8 22.8L10.75 21.7L7.55 22.4L5.85 19.6L2.8 18.45L3.1 15.2L1.2 12.55L3.1 9.9L2.8 6.65L5.85 5.5L7.55 2.7L10.75 3.4L12 1.75Z"
          fill="#FF5A36"
        />
        <path
          d="M8.5 12.3L10.9 14.7L15.8 9.6"
          stroke="white"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

interface EarnedBadgeDef {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  toneDark: string;
  toneLight: string;
}

export function computeEarnedBadges(
  profile: UserPublicProfile
): EarnedBadgeDef[] {
  const earned: EarnedBadgeDef[] = [];
  if (profile.username?.toLowerCase() === "mohamed") {
    earned.push({
      id: "founder-quefm",
      label: "Founder · Que.fm",
      description: "Founder & Creator of Que.fm",
      icon: <Award className="h-3 w-3" />,
      toneDark:
        "border-amber-400/60 bg-gradient-to-r from-amber-500/25 to-[#FF5A36]/25 text-amber-200",
      toneLight:
        "border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800",
    });
  }
  const streak = Number(profile.streak_days || 0);
  const answers = Number(profile.answered_count || 0);
  const followers = Number(profile.followers_count || 0);
  const likes = Number(profile.total_likes_count || 0);

  if (streak >= 30) {
    earned.push({
      id: "streak-30",
      label: "30-Day Legend",
      description: `Active ${streak}-day streak on Que.fm`,
      icon: <Zap className="h-3 w-3" />,
      toneDark: "border-amber-400/35 bg-amber-400/15 text-amber-200",
      toneLight: "border-amber-200 bg-amber-50 text-amber-700",
    });
  } else if (streak >= 7) {
    earned.push({
      id: "streak-7",
      label: "7-Day Regular",
      description: `Active ${streak}-day streak on Que.fm`,
      icon: <Flame className="h-3 w-3" />,
      toneDark: "border-[#FF5A36]/40 bg-[#FF5A36]/20 text-orange-200",
      toneLight: "border-orange-200 bg-orange-50 text-[#FF5A36]",
    });
  } else if (streak >= 3) {
    earned.push({
      id: "streak-3",
      label: "3-Day Spark",
      description: `Active ${streak}-day streak on Que.fm`,
      icon: <Flame className="h-3 w-3" />,
      toneDark: "border-amber-300/30 bg-amber-400/10 text-amber-200",
      toneLight: "border-amber-200 bg-amber-50 text-amber-700",
    });
  }

  if (answers >= 25) {
    earned.push({
      id: "answers-25",
      label: "Top Responder",
      description: `Published ${answers} answers`,
      icon: <Award className="h-3 w-3" />,
      toneDark: "border-indigo-400/35 bg-indigo-400/15 text-indigo-200",
      toneLight: "border-indigo-200 bg-indigo-50 text-indigo-700",
    });
  } else if (answers >= 1) {
    earned.push({
      id: "answers-1",
      label: "First Answer",
      description: "Published their first answer on Que.fm",
      icon: <MessageCircle className="h-3 w-3" />,
      toneDark: "border-emerald-400/30 bg-emerald-400/15 text-emerald-200",
      toneLight: "border-emerald-200 bg-emerald-50 text-emerald-700",
    });
  }

  if (likes >= 50) {
    earned.push({
      id: "likes-50",
      label: "Crowd Favorite",
      description: `Received ${likes} total likes`,
      icon: <Heart className="h-3 w-3" />,
      toneDark: "border-rose-400/35 bg-rose-400/15 text-rose-200",
      toneLight: "border-rose-200 bg-rose-50 text-rose-700",
    });
  }

  if (followers >= 25) {
    earned.push({
      id: "followers-25",
      label: "Rising Creator",
      description: `Followed by ${followers} people`,
      icon: <Star className="h-3 w-3" />,
      toneDark: "border-sky-400/35 bg-sky-400/15 text-sky-200",
      toneLight: "border-sky-200 bg-sky-50 text-sky-700",
    });
  }

  earned.push({
    id: "founding",
    label: "Founding Member",
    description: "Early member of Que.fm",
    icon: <ShieldCheck className="h-3 w-3" />,
    toneDark: "border-white/15 bg-white/10 text-slate-200",
    toneLight: "border-slate-200 bg-slate-100 text-slate-700",
  });

  return earned.slice(0, 4);
}

export function EarnedBadgesRow({
  profile,
  variant = "dark",
}: {
  profile: UserPublicProfile;
  variant?: "dark" | "light";
}) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const badges = computeEarnedBadges(profile);
  if (badges.length === 0) return null;

  const selectedBadge = badges.find((b) => b.id === selectedId) || null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {badges.map((b) => (
          <button
            key={b.id}
            type="button"
            title={b.description}
            onClick={() => setSelectedId((prev) => (prev === b.id ? null : b.id))}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs transition cursor-pointer ${
              variant === "dark" ? b.toneDark : b.toneLight
            } ${selectedId === b.id ? "ring-2 ring-[#FF5A36]/60" : ""}`}
          >
            {b.icon}
            <span>{b.label}</span>
          </button>
        ))}
      </div>
      {selectedBadge && (
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold ${
            variant === "dark"
              ? "border-white/15 bg-slate-900/90 text-slate-100"
              : "border-slate-200 bg-white text-slate-700 shadow-xs"
          }`}
        >
          {selectedBadge.icon}
          <span>
            <strong>{selectedBadge.label}:</strong> {selectedBadge.description}
          </span>
        </div>
      )}
    </div>
  );
}
