export type VoxaTheme = "light" | "dark";

const THEME_STORAGE_KEY = "voxa_theme";

export function getVoxaTheme(): VoxaTheme {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // ignore
  }
  return "light";
}

export function applyVoxaTheme(theme: VoxaTheme): void {
  if (typeof window === "undefined") return;
  const isDark = theme === "dark";
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle("voxa-dark", isDark);
  document.documentElement.setAttribute("data-theme", theme);
  // Also set on body for better coverage
  document.body.classList.toggle("dark", isDark);
  document.body.classList.toggle("voxa-dark", isDark);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function toggleVoxaTheme(): VoxaTheme {
  const next: VoxaTheme = getVoxaTheme() === "dark" ? "light" : "dark";
  applyVoxaTheme(next);
  return next;
}

export interface QueAccentPalette {
  id: string;
  name: string;
  hex: string;
  soft: string;
}

export const QUE_ACCENT_PALETTES: QueAccentPalette[] = [
  { id: "flame", name: "Flame", hex: "#FF5A36", soft: "rgba(255, 90, 54, 0.12)" },
  { id: "violet", name: "Violet", hex: "#7C3AED", soft: "rgba(124, 58, 237, 0.12)" },
  { id: "ocean", name: "Ocean", hex: "#0284C7", soft: "rgba(2, 132, 199, 0.12)" },
  { id: "emerald", name: "Emerald", hex: "#059669", soft: "rgba(5, 150, 105, 0.12)" },
  { id: "rose", name: "Rose", hex: "#E11D48", soft: "rgba(225, 29, 72, 0.12)" },
  { id: "amber", name: "Amber", hex: "#D97706", soft: "rgba(217, 119, 6, 0.12)" },
];

export const ACCENT_STORAGE_KEY = "que_accent_color";

export function applyAccentTheme(hex?: string | null, persist = true): void {
  if (typeof window === "undefined") return;
  const clean = (hex || "#FF5A36").trim();
  const match = QUE_ACCENT_PALETTES.find(
    (p) => p.hex.toLowerCase() === clean.toLowerCase()
  );
  const resolvedHex = match ? match.hex : clean.startsWith("#") ? clean : "#FF5A36";
  const resolvedSoft = match ? match.soft : "rgba(255, 90, 54, 0.12)";
  document.documentElement.style.setProperty("--que-accent", resolvedHex);
  document.documentElement.style.setProperty("--que-accent-soft", resolvedSoft);
  let metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!metaTheme) {
    metaTheme = document.createElement("meta");
    metaTheme.name = "theme-color";
    document.head.appendChild(metaTheme);
  }
  metaTheme.content = resolvedHex;
  if (persist) {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, resolvedHex);
    } catch {
      // ignore storage errors
    }
  }
}

export function getStoredAccentTheme(): string {
  if (typeof window === "undefined") return "#FF5A36";
  try {
    return window.localStorage.getItem(ACCENT_STORAGE_KEY) || "#FF5A36";
  } catch {
    return "#FF5A36";
  }
}

export function initAccentTheme(userAccent?: string | null): string {
  const chosen = userAccent || getStoredAccentTheme();
  applyAccentTheme(chosen);
  return chosen;
}

export interface QueProfileMode {
  id: string;
  label: string;
  labelAr: string;
}

export const QUE_PROFILE_MODES: QueProfileMode[] = [
  { id: "open", label: "Open to Talk", labelAr: "متاح للدردشة" },
  { id: "ama", label: "Ask Me Anything", labelAr: "اسألني أي شيء" },
  { id: "music", label: "Listening to Music", labelAr: "أستمع للموسيقى" },
  { id: "busy", label: "Busy / Studying", labelAr: "مشغول / أذاكر" },
  { id: "night", label: "Late Night", labelAr: "سهران" },
  { id: "chilling", label: "Chilling", labelAr: "مسترخي" },
];

export function resolveProfileMode(raw?: string | null): QueProfileMode | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  return (
    QUE_PROFILE_MODES.find(
      (m) =>
        m.id === clean ||
        m.label.toLowerCase() === clean ||
        m.labelAr === raw.trim()
    ) || null
  );
}
