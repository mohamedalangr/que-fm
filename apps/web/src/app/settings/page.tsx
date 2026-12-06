"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPublicProfile, VibeFilterLevel } from "@voxa/shared";
import {
  ArrowLeft,
  BarChart2,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Gift,
  KeyRound,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Palette,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  AUTH_USER_KEY,
  clearStoredAuth,
  getStoredToken,
  voxaApi,
} from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { ProfileMediaModal } from "@/components/ProfileMediaModal";
import { VerifiedBadge } from "@/components/QueBadges";

const NOTIFICATION_ITEMS = [
  { key: "push_personal_question", label: "New personal question", icon: "phone" },
  { key: "push_question", label: "New question", icon: "phone" },
  { key: "push_answer", label: "New answer", icon: "phone" },
  { key: "push_like", label: "New like", icon: "phone" },
  { key: "push_poll_vote", label: "New photo poll vote", icon: "phone" },
  { key: "push_reward", label: "New reward", icon: "phone" },
  { key: "push_mention", label: "New mention", icon: "phone" },
  { key: "push_follower", label: "New follower", icon: "phone" },
  { key: "push_friend_poll", label: "Friend created a photo poll", icon: "phone" },
  { key: "email_personal_question", label: "New personal question", icon: "mail" },
  { key: "email_question", label: "New question", icon: "mail" },
] as const;

const MOOD_EMOJIS = ["😂", "🔥", "🌙", "🎧", "✨", "😎", "🚀", "❤️"];

export default function SettingsPage() {
  const router = useRouter();
  const { lang, t, toggleLang } = useVoxaLang();
  const [user, setUser] = useState<UserPublicProfile | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [changingUsername, setChangingUsername] = useState(false);
  const [usernameMsg, setUsernameMsg] = useState<string | null>(null);
  const [changesRemaining, setChangesRemaining] = useState<number>(2);
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [location, setLocation] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [amaTopic, setAmaTopic] = useState("");
  const [mutedWords, setMutedWords] = useState("");
  const [moodEmoji, setMoodEmoji] = useState("😂");
  const [allowAnonymous, setAllowAnonymous] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [vibeLevel, setVibeLevel] = useState<VibeFilterLevel>("balanced");
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [mediaModalTarget, setMediaModalTarget] = useState<
    "avatar" | "cover" | null
  >(null);
  const [toast, setToast] = useState<string | null>(null);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  // Verified Badge Request State
  const [verifRequest, setVerifRequest] = useState<{
    status: "pending" | "approved" | "rejected";
    reason: string;
    social_link?: string;
    admin_note?: string;
  } | null>(null);
  const [verifEligibility, setVerifEligibility] = useState<{
    eligible: boolean;
    completed: number;
    total: number;
    checks: Array<{ id: string; label: string; met: boolean }>;
  } | null>(null);
  const [verifReason, setVerifReason] = useState("");
  const [verifSocialLink, setVerifSocialLink] = useState("");
  const [submittingVerif, setSubmittingVerif] = useState(false);

  // Email Verification (6-Digit OTP) State
  const [emailVerifStatus, setEmailVerifStatus] = useState<{
    email: string;
    email_verified: boolean;
  } | null>(null);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpBusy, setEmailOtpBusy] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const loadSettings = async () => {
    try {
      if (!getStoredToken()) {
        setIsUnauthenticated(true);
        return;
      }
      setIsUnauthenticated(false);
      const me = await voxaApi.getMe();
      setUser(me);
      setDisplayName(me.display_name);
      setNewUsername(me.username);
      setBio(me.bio || "");
      setAvatarUrl(me.avatar_url || "");
      setCoverUrl(me.cover_url || "");
      setLocation(me.location || "Cairo • Dubai");
      setWebsiteUrl(me.website_url || `que.fm/@${me.username}`);
      setHashtags(me.hashtags || "#design #music #late_night #voxa");
      setAmaTopic(me.ama_topic || "");
      setMutedWords(me.muted_words || "");
      setMoodEmoji(me.mood_emoji || "😂");
      setAllowAnonymous(me.allow_anonymous);
      setIsOnline(me.is_online !== false);
      setVibeLevel(me.vibe_filter_level);
      setNotifPrefs(me.notification_prefs || {});
      voxaApi
        .getMyVerificationRequest()
        .then((res) => {
          setVerifRequest(res.request);
          if (res.eligibility) setVerifEligibility(res.eligibility);
        })
        .catch(() => {});
      voxaApi
        .getEmailVerificationStatus()
        .then(setEmailVerifStatus)
        .catch(() => {});
    } catch {
      setIsUnauthenticated(true);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "avatar" | "cover"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result || "");
        const ext = file.name.split(".").pop() || "png";
        const res = await voxaApi.uploadImageBase64(base64, ext);
        if (target === "avatar") {
          setAvatarUrl(res.image_url);
        } else {
          setCoverUrl(res.image_url);
        }
        showToast(
          target === "avatar" ? "Avatar photo uploaded!" : "Cover banner uploaded!"
        );
      } catch {
        showToast("Could not upload image");
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleNotif = async (key: string) => {
    const nextPrefs = {
      ...notifPrefs,
      [key]: !(notifPrefs[key] ?? true),
    };
    setNotifPrefs(nextPrefs);
    try {
      const updated = await voxaApi.updateProfile({
        notification_prefs: nextPrefs,
      });
      setUser(updated);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
      }
      showToast("Notification preference saved");
    } catch {
      // ignore
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await voxaApi.updateProfile({
        display_name: displayName,
        bio,
        avatar_url: avatarUrl || undefined,
        cover_url: coverUrl || undefined,
        location,
        website_url: websiteUrl,
        hashtags,
        ama_topic: amaTopic.trim() || null,
        muted_words: mutedWords.trim() || null,
        mood_emoji: moodEmoji,
        allow_anonymous: allowAnonymous,
        is_online: isOnline,
        vibe_filter_level: vibeLevel,
        notification_prefs: notifPrefs,
      });
      setUser(updated);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
        window.dispatchEvent(new Event("voxa-auth-change"));
      }
      showToast("Profile & settings saved!");
    } finally {
      setSaving(false);
    }
  };

  if (isUnauthenticated) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <h1 className="text-xl font-black text-slate-900">
          Sign in to edit your Settings
        </h1>
        <p className="text-xs text-slate-500">
          Log in to customize your profile avatar, mood emoji, and notification
          switches.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FF5A36] px-6 py-3 text-sm font-extrabold text-white"
        >
          <LogIn className="h-4 w-4" />
          <span>Go to Log in / Sign up</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      {toast && (
        <div className="fixed bottom-20 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hidden File Inputs for Real Device Avatar & Cover Upload */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleImageFileUpload(e, "avatar")}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleImageFileUpload(e, "cover")}
        className="hidden"
      />

      {/* Top Settings Bar (Image 4) */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href={`/u/${user?.username || "layla"}`}
            className="rounded-full p-1 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-black text-slate-900">{t.settings}</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-black text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36]"
          >
            {lang === "en" ? "🌐 عربي" : "🌐 EN"}
          </button>
          <span className="rounded-full bg-slate-100 px-3.5 py-1 text-xs font-extrabold text-slate-700">
            VIP
          </span>
        </div>
      </div>

      {/* Section 1: Profile Edit & Real Avatar/Cover Upload */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#FF3B5C]">
          {t.profileAndAppearance}
        </h2>

        {/* Avatar & Cover Upload Preview Row */}
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-slate-50 p-4 border border-slate-200/80">
          <div className="relative">
            <img
              src={
                voxaApi.resolveMediaUrl(avatarUrl) ||
                `https://api.dicebear.com/9.x/glass/svg?seed=${
                  user?.username || "layla"
                }`
              }
              alt="Avatar"
              className="h-16 w-16 rounded-full border-2 border-[#FF5A36] object-cover"
            />
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs shadow">
              {moodEmoji}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => setMediaModalTarget("avatar")}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <Camera className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>Change Avatar (Gallery / Camera)</span>
            </button>

            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => setMediaModalTarget("cover")}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <Camera className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>Change Cover (Gallery / Camera)</span>
            </button>
          </div>
        </div>

        {/* Mood Emoji Picker */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">
            Avatar Mood Status Emoji
          </label>
          <div className="flex flex-wrap gap-2">
            {MOOD_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setMoodEmoji(em)}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-lg border transition ${
                  moodEmoji === em
                    ? "border-[#FF5A36] bg-orange-50 scale-110 shadow-xs"
                    : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                {lang === "ar" ? "اسم المستخدم (@username)" : "Username (@handle)"}
              </label>
              <span className="text-[10px] font-bold text-slate-500">
                {lang === "ar"
                  ? `متبقي ${changesRemaining} محاولة`
                  : `${changesRemaining} changes left`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                maxLength={24}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#FF5A36] focus:outline-none"
              />
              <button
                type="button"
                disabled={changingUsername || !newUsername.trim() || newUsername === user?.username}
                onClick={async () => {
                  setChangingUsername(true);
                  setUsernameMsg(null);
                  try {
                    const res = await voxaApi.changeUsername(newUsername);
                    setChangesRemaining(res.changes_remaining);
                    setUsernameMsg(
                      lang === "ar"
                        ? `تم تغيير الاسم إلى @${res.username}`
                        : `Updated to @${res.username} (${res.changes_remaining} left)`
                    );
                    if (user) {
                      setUser({ ...user, username: res.username });
                    }
                  } catch (err: unknown) {
                    setUsernameMsg(err instanceof Error ? err.message : "Could not change username");
                  } finally {
                    setChangingUsername(false);
                  }
                }}
                className="rounded-full bg-slate-900 px-3.5 py-2 text-[11px] font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 transition shrink-0"
              >
                {changingUsername ? "..." : lang === "ar" ? "تغيير" : "Update"}
              </button>
            </div>
            {usernameMsg && (
              <p className="text-[11px] font-bold text-[#FF5A36]">{usernameMsg}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Location (📍)
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {t.aboutBioLabel}
          </label>
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
            <Clock className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>24-Hour Live AMA Event Topic (Shown at top of your profile)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. Late Night AMA — Ask me anything before midnight!"
            value={amaTopic}
            onChange={(e) => setAmaTopic(e.target.value)}
            className="w-full rounded-xl border border-orange-200 bg-orange-50/40 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>Custom Muted Words (Personal Vibe Shield, comma-separated)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. spoilers, crypto, promo, gossip"
            value={mutedWords}
            onChange={(e) => setMutedWords(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Website / Social Link
            </label>
            <input
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Interest Hashtags (#)
            </label>
            <input
              type="text"
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Custom Social Bio Link & Share Preview */}
        {user && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {lang === "ar"
                    ? "معاينة رابط البايو للمشاركة"
                    : "Social Bio Link Preview"}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lang === "ar"
                    ? "هكذا يظهر رابطك عند مشاركته في واتساب أو إنستغرام"
                    : "How your link appears when shared on WhatsApp, X, or Instagram"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const bioText =
                    lang === "ar"
                      ? `اسألني أي شيء بشكل مجهول على Que.fm: https://quefm.space/@${user.username}`
                      : `Ask me anything anonymously on Que.fm: https://quefm.space/@${user.username}`;
                  navigator.clipboard?.writeText(bioText).catch(() => {});
                  setToast(
                    lang === "ar"
                      ? "تم نسخ نص البايو والرابط!"
                      : "Copied bio snippet & link!"
                  );
                }}
                className="rounded-full bg-[#FF5A36] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#e94d2b] transition"
              >
                {lang === "ar" ? "نسخ نص البايو" : "Copy Bio"}
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1">
              <div className="text-[11px] font-bold text-[#FF5A36]">
                que.fm/@{user.username}
              </div>
              <div className="text-xs font-bold text-slate-900">
                {displayName || user.display_name} (@{user.username}) — Que.fm
              </div>
              <div className="text-[11px] text-slate-500 line-clamp-2">
                {bio ||
                  (lang === "ar"
                    ? "اسألني أي شيء بشكل مجهول — ردود صوتية ونصية!"
                    : "Ask me anything anonymously — voice & text replies!")}
              </div>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 pt-2">
          <div className="flex items-center justify-between py-3">
            <span className="text-sm font-medium text-slate-800">
              Allow anonymous questions
            </span>
            <button
              type="button"
              onClick={() => setAllowAnonymous(!allowAnonymous)}
              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                allowAnonymous ? "bg-[#FF3B5C]/35" : "bg-slate-200"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full shadow-md transition-transform ${
                  allowAnonymous
                    ? "translate-x-5 bg-[#FF3B5C]"
                    : "translate-x-0 bg-slate-400"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between py-3">
            <span className="text-sm font-medium text-slate-800">
              Show online status (● Online)
            </span>
            <button
              type="button"
              onClick={() => setIsOnline(!isOnline)}
              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                isOnline ? "bg-[#FF3B5C]/35" : "bg-slate-200"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full shadow-md transition-transform ${
                  isOnline
                    ? "translate-x-5 bg-[#FF3B5C]"
                    : "translate-x-0 bg-slate-400"
                }`}
              />
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-full bg-[#FF5A36] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
        >
          {saving
            ? lang === "ar"
              ? "جارٍ الحفظ..."
              : "Saving..."
            : lang === "ar"
            ? "حفظ الملف والمظهر"
            : "Save Profile & Appearance"}
        </button>
      </form>

      {/* Section 2: Notifications List with Coral Switches */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#FF3B5C] mb-4">
          {lang === "ar" ? "الإشعارات" : "Notifications"}
        </h2>

        <div className="divide-y divide-slate-100">
          {NOTIFICATION_ITEMS.map((item) => {
            const isChecked = notifPrefs[item.key] ?? true;
            return (
              <div
                key={item.key}
                className="flex items-center justify-between py-3.5"
              >
                <div className="flex items-center gap-3.5">
                  {item.icon === "phone" ? (
                    <Smartphone className="h-5 w-5 text-slate-300" />
                  ) : (
                    <Mail className="h-5 w-5 text-slate-300" />
                  )}
                  <span className="text-sm font-medium text-slate-800">
                    {item.label}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isChecked}
                  onClick={() => handleToggleNotif(item.key)}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    isChecked ? "bg-[#FF3B5C]/35" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full shadow-md transition-transform ${
                      isChecked
                        ? "translate-x-5 bg-[#FF3B5C]"
                        : "translate-x-0 bg-slate-400"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
      {/* Section 3: Change Password & Account Sign Out */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#FF3B5C]" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#FF3B5C]">
            {lang === "ar" ? "الأمان والحساب" : "Security & Account"}
          </h2>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!currentPassword || newPassword.length < 6) return;
            setChangingPass(true);
            try {
              const res = await voxaApi.changePassword(
                currentPassword,
                newPassword
              );
              setCurrentPassword("");
              setNewPassword("");
              showToast(res.message);
            } catch (err: unknown) {
              showToast(
                err instanceof Error ? err.message : "Could not update password"
              );
            } finally {
              setChangingPass(false);
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="••••••"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              New Password (6+ chars)
            </label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={changingPass}
            className="rounded-xl bg-slate-900 py-2.5 px-4 text-xs font-extrabold text-white hover:bg-slate-800 transition"
          >
            {changingPass ? "Updating..." : "Update Password"}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const archive = await voxaApi.exportMyArchive();
                  const blob = new Blob([JSON.stringify(archive, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = `que-archive-${
                    user?.username || "creator"
                  }.json`;
                  link.click();
                  URL.revokeObjectURL(url);
                  showToast("Downloaded your Q&A archive JSON!");
                } catch {
                  showToast("Could not export archive");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
            >
              <Download className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>Export My Q&A Archive (JSON)</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await voxaApi.clearBlockedInbox();
                  showToast(res.message);
                } catch {
                  showToast("Could not clear blocked inbox");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Filtered Spam Inbox</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              clearStoredAuth();
              router.push("/");
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-100 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>
              {lang === "ar" ? "تسجيل الخروج من Que.fm" : "Log out of Que.fm"}
            </span>
          </button>
        </div>
      </section>
      {/* Email Verification (6-Digit OTP) Card */}
      {emailVerifStatus && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Mail className="h-4 w-4 text-[#FF5A36]" />
                <span>
                  {lang === "ar" ? "توثيق البريد الإلكتروني" : "Email Verification"}
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                {emailVerifStatus.email || "No email set"}
              </p>
            </div>
            {emailVerifStatus.email_verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                <span>Email Verified</span>
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">
                Unverified
              </span>
            )}
          </div>

          {!emailVerifStatus.email_verified && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={emailOtpBusy}
                  onClick={async () => {
                    setEmailOtpBusy(true);
                    try {
                      const res = await voxaApi.sendEmailVerificationCode();
                      if (res.sent) setEmailOtpSent(true);
                      showToast(res.message);
                    } catch (err: unknown) {
                      showToast(
                        err instanceof Error ? err.message : "Could not send code"
                      );
                    } finally {
                      setEmailOtpBusy(false);
                    }
                  }}
                  className="rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#e94d2b] transition disabled:opacity-60"
                >
                  {emailOtpBusy
                    ? "Sending..."
                    : emailOtpSent
                    ? "Resend 6-Digit Code"
                    : "Send 6-Digit Code to Email"}
                </button>
              </div>

              {emailOtpSent && (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    value={emailOtpCode}
                    onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, ""))}
                    className="w-44 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center font-mono text-sm font-black tracking-widest text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={emailOtpBusy || emailOtpCode.length !== 6}
                    onClick={async () => {
                      setEmailOtpBusy(true);
                      try {
                        const res = await voxaApi.confirmEmailVerificationCode(emailOtpCode);
                        setEmailVerifStatus((prev) =>
                          prev ? { ...prev, email_verified: true } : prev
                        );
                        setEmailOtpCode("");
                        setEmailOtpSent(false);
                        showToast(res.message);
                      } catch (err: unknown) {
                        showToast(
                          err instanceof Error ? err.message : "Invalid code"
                        );
                      } finally {
                        setEmailOtpBusy(false);
                      }
                    }}
                    className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    Verify Email ✓
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Invite Friends & Referral Rewards (+100 Flame Coins) */}
      {user && (
        <section className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50/70 via-white to-rose-50/70 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Gift className="h-4 w-4 text-[#FF5A36]" />
              <span>
                {lang === "ar"
                  ? "ادعُ أصدقاءك · واربح +100 عملة لكل منكما"
                  : "Invite Friends · Earn +100 Coins Each"}
              </span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Share your personal invite link — when a friend signs up, you both receive +100 Flame Coins.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const url = `${window.location.origin}/signup?ref=${encodeURIComponent(user.username)}`;
              navigator.clipboard?.writeText(url).catch(() => {});
              showToast("Invite link copied — you and your friend both get +100 Coins");
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#e94d2b] transition"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Copy Invite Link</span>
          </button>
        </section>
      )}

      {/* Custom Profile Accent Color & Share My Que.fm Stats */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Palette className="h-4 w-4 text-[#FF5A36]" />
              <span>Profile Card Theme &amp; Shareable Stats</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize your Story Card gradient and copy your Que.fm summary stats.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => {
                const text = `My Que.fm Stats\n• ${user.answered_count} Q&As Answered\n• ${user.voice_answers_count} Voice Notes\n• ${user.streak_days}d Streak\nAsk me anything: ${window.location.origin}/@${user.username}`;
                navigator.clipboard?.writeText(text).catch(() => {});
                showToast("Que.fm stats copied to clipboard");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              <BarChart2 className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span>Share My Stats</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "sunset-glow", label: "Coral", hex: "#FF5A36" },
              { id: "neon-pulse", label: "Electric Violet", hex: "#7C3AED" },
              { id: "cyber-mint", label: "Emerald", hex: "#059669" },
              { id: "midnight", label: "Ocean Blue", hex: "#0284C7" },
              { id: "minimal-mono", label: "Minimal Mono", hex: "#334155" },
            ] as const
          ).map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              onClick={async () => {
                try {
                  const updated = await voxaApi.updateProfile({
                    theme_preference: swatch.id,
                  });
                  setUser(updated);
                  showToast(`Profile accent set to ${swatch.label} 🎨`);
                } catch {
                  showToast("Could not update theme");
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
                user?.theme_preference === swatch.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"
              }`}
            >
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: swatch.hex }}
              />
              <span>{swatch.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Verified Profile Badge Request Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span>
                {lang === "ar" ? "شارة التوثيق الرسمية" : "Verified Profile Seal"}
              </span>
              <VerifiedBadge size="sm" />
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete all 4 milestones to request your official Que.fm Verified Seal.{" "}
              <Link href="/policies" className="font-semibold text-[#FF5A36] hover:underline">
                View Policies →
              </Link>
            </p>
          </div>
          {user?.is_verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-xs font-bold text-[#FF5A36]">
              <VerifiedBadge size="sm" />
              <span>Verified</span>
            </span>
          )}
        </div>

        {/* 4-Milestone Verification Progress Checklist */}
        {!user?.is_verified && verifEligibility && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>Verification Milestones</span>
              <span className="text-[#FF5A36]">
                {verifEligibility.completed} / {verifEligibility.total} Completed
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF5A36] to-[#FF3B5C] transition-all duration-500"
                style={{
                  width: `${Math.round(
                    (verifEligibility.completed / Math.max(1, verifEligibility.total)) * 100
                  )}%`,
                }}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-1.5">
              {verifEligibility.checks.map((chk) => (
                <div
                  key={chk.id}
                  className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                    chk.met
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-white text-slate-500 border border-slate-200"
                  }`}
                >
                  {chk.met ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  )}
                  <span className="truncate">{chk.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {user?.is_verified ? (
          <div className="rounded-xl bg-orange-50/70 border border-orange-200/80 p-3 text-xs font-semibold text-slate-800">
            Your profile is officially verified. Your Que.fm Verified Seal appears across the Wall, your Profile, and Story Cards.
          </div>
        ) : verifRequest?.status === "pending" ? (
          <div className="inline-flex items-center gap-2 w-full rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-800">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              Your verification request is pending admin review. Reason: &ldquo;{verifRequest.reason}&rdquo;
            </span>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (verifReason.trim().length < 5) {
                showToast("Please enter at least 5 characters for your reason.");
                return;
              }
              setSubmittingVerif(true);
              try {
                await voxaApi.submitVerificationRequest({
                  reason: verifReason.trim(),
                  social_link: verifSocialLink.trim() || undefined,
                });
                const fresh = await voxaApi.getMyVerificationRequest();
                setVerifRequest(fresh.request);
                setVerifReason("");
                setVerifSocialLink("");
                showToast("Verification request sent to Admin!");
              } catch (err: unknown) {
                showToast(
                  err instanceof Error ? err.message : "Could not submit request"
                );
              } finally {
                setSubmittingVerif(false);
              }
            }}
            className="space-y-2.5"
          >
            {verifRequest?.status === "rejected" && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-semibold text-rose-700">
                Previous request was declined
                {verifRequest.admin_note ? `: ${verifRequest.admin_note}` : ""}. You can submit a new request below.
              </div>
            )}
            <input
              type="text"
              required
              minLength={5}
              maxLength={300}
              placeholder="Why should your account be verified? (e.g. Creator, Public Figure)"
              value={verifReason}
              onChange={(e) => setVerifReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              maxLength={200}
              placeholder="Optional social link (Instagram, TikTok, X...)"
              value={verifSocialLink}
              onChange={(e) => setVerifSocialLink(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingVerif || (verifEligibility !== null && !verifEligibility.eligible)}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 transition disabled:opacity-50"
            >
              {verifEligibility && !verifEligibility.eligible && (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>
                {verifEligibility && !verifEligibility.eligible
                  ? `Complete ${verifEligibility.total - verifEligibility.completed} More Milestone(s) to Unlock`
                  : submittingVerif
                  ? "Submitting..."
                  : "Request Verified Seal"}
              </span>
            </button>
          </form>
        )}
      </section>

      {/* Danger Zone: Self-Service Account Deletion */}
      <section className="rounded-3xl border border-rose-200 bg-rose-50/40 p-6 shadow-xs space-y-3">
        <h2 className="text-sm font-black text-rose-700">
          {lang === "ar" ? "منطقة الخطر — حذف الحساب" : "Danger Zone — Delete Account"}
        </h2>
        <p className="text-xs text-slate-600">
          {lang === "ar"
            ? "حذف حسابك سيؤدي إلى إزالة ملفك الشخصي وإجاباتك وأسئلتك بشكل نهائي."
            : "Permanently delete your Que.fm account, answers, and inbox. This cannot be undone."}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const passInput = form.elements.namedItem("deletePassword") as HTMLInputElement | null;
            const pwd = passInput?.value || "";
            if (!pwd) return;
            if (
              !window.confirm(
                lang === "ar"
                  ? "هل أنت متأكد من حذف حسابك نهائياً؟"
                  : "Are you sure you want to permanently delete your account?"
              )
            ) {
              return;
            }
            try {
              await voxaApi.deleteMyAccount(pwd);
              window.localStorage.removeItem("voxa_token");
              window.localStorage.removeItem("voxa_user");
              window.dispatchEvent(new Event("voxa-auth-change"));
              window.location.href = "/";
            } catch (err: unknown) {
              showToast(
                err instanceof Error ? err.message : "Could not delete account"
              );
            }
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            name="deletePassword"
            type="password"
            required
            placeholder={
              lang === "ar" ? "أدخل كلمة المرور للتأكيد" : "Enter password to confirm"
            }
            className="flex-1 min-w-[200px] rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 focus:border-rose-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 transition"
          >
            {lang === "ar" ? "حذف حسابي نهائياً" : "Delete My Account"}
          </button>
        </form>
      </section>

      <ProfileMediaModal
        isOpen={mediaModalTarget !== null}
        target={mediaModalTarget || "avatar"}
        onClose={() => setMediaModalTarget(null)}
        onUpdated={(updated) => {
          setUser(updated);
          setAvatarUrl(updated.avatar_url || "");
          setCoverUrl(updated.cover_url || "");
          showToast("Profile image updated!");
        }}
      />
    </div>
  );
}
