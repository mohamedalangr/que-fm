"use client";

import React from "react";
import { voxaApi } from "@/lib/api";

interface UserAvatarProps {
  src?: string | null;
  username: string;
  alt?: string;
  className?: string;
}

export function UserAvatar({
  src,
  username,
  alt,
  className = "h-10 w-10 rounded-full border border-slate-200 bg-slate-100 object-cover",
}: UserAvatarProps) {
  const fallback = `https://api.dicebear.com/9.x/glass/svg?seed=${encodeURIComponent(
    username || "voxa"
  )}`;
  const resolved = voxaApi.resolveMediaUrl(src) || fallback;

  return (
    <img
      src={resolved}
      alt={alt || username}
      onError={(e) => {
        if (e.currentTarget.src !== fallback) {
          e.currentTarget.src = fallback;
        }
      }}
      className={className}
    />
  );
}
