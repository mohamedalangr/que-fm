"use client";

export type VoxaTheme = "light" | "dark";

const THEME_KEY = "voxa_theme";

export function getVoxaTheme(): VoxaTheme {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
}

export function applyVoxaTheme(theme: VoxaTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("voxa-dark");
  } else {
    root.classList.remove("voxa-dark");
  }
}

export function toggleVoxaTheme(): VoxaTheme {
  const next: VoxaTheme = getVoxaTheme() === "dark" ? "light" : "dark";
  if (typeof window !== "undefined") {
    window.localStorage.setItem(THEME_KEY, next);
    applyVoxaTheme(next);
    window.dispatchEvent(new Event("voxa-theme-change"));
  }
  return next;
}
