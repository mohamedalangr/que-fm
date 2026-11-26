"use client";

import React from "react";

/**
 * Playful incognito mascot avatar with sunglasses/ears inspired by Image 1 & Image 3 of ASKfm.
 */
export function IncognitoAvatar({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dims =
    size === "sm"
      ? "h-7 w-7"
      : size === "lg"
      ? "h-12 w-12"
      : "h-10 w-10";

  return (
    <div
      className={`${dims} shrink-0 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shadow-inner`}
      title="Anonymous Sender"
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className="w-3/4 h-3/4"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Cat/Owl ears silhouette */}
        <path
          d="M7 14L10 6L15 11H21L26 6L29 14C30.5 16.5 31 20 30 24C28.5 28.5 24 31 18 31C12 31 7.5 28.5 6 24C5 20 5.5 16.5 7 14Z"
          fill="#CBD5E1"
        />
        {/* Cool Sunglasses */}
        <rect x="7" y="15" width="9" height="6" rx="2" fill="#334155" />
        <rect x="20" y="15" width="9" height="6" rx="2" fill="#334155" />
        <path d="M16 17.5H20" stroke="#334155" strokeWidth="2" />
      </svg>
    </div>
  );
}
