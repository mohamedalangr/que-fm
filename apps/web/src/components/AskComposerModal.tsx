"use client";

import React, { useEffect, useMemo, useState } from "react";
import { QuestionMode, UserPublicProfile } from "@voxa/shared";
import {
  BarChart2,
  ChevronDown,
  Crown,
  Flame,
  MessageCircleQuestion,
  Search,
  Send,
  Shuffle,
  Users,
  X,
} from "lucide-react";
import { getStoredToken, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";
import { playVoxaSfx } from "@/lib/sfx";
import { IncognitoAvatar } from "./IncognitoAvatar";

interface AskComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipientUsername?: string;
  recipientDisplayName?: string;
  recipientAvatar?: string | null;
  initialPrompt?: string;
  allowRecipientPicker?: boolean;
  onSentSuccess?: () => void;
}

const RANDOM_ICEBREAKERS_EN = [
  "How many times have you fallen in love?",
  "What has life taught you so far?",
  "If you had one wish right now, what would you wish for?",
  "What is your favorite sound in the world?",
  "What is it like to fall in love with your best friend?",
  "Coffee vs Matcha — which one wins?",
];

const RANDOM_ICEBREAKERS_AR = [
  "ما أهم درس علمتك إياه الحياة حتى الآن؟",
  "لو كان لديك أمنية واحدة الآن، ماذا ستتمنى؟",
  "ما أكثر صوت تحب سماعه في العالم؟",
  "رأي غير شائع تؤمن به بقوة؟",
  "العمل ليلاً أم الصباح الباكر — أيهما تفضّل؟",
];

export function AskComposerModal({
  isOpen,
  onClose,
  recipientUsername = "layla",
  recipientDisplayName = "Layla Al-Mansoor",
  recipientAvatar,
  initialPrompt = "",
  allowRecipientPicker = false,
  onSentSuccess,
}: AskComposerModalProps) {
  const { lang } = useVoxaLang();
  const isAr = lang === "ar";

  const [selectedRecipient, setSelectedRecipient] = useState<{
    username: string;
    display_name: string;
    avatar_url?: string | null;
  }>({
    username: recipientUsername,
    display_name: recipientDisplayName,
    avatar_url: recipientAvatar,
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [candidates, setCandidates] = useState<UserPublicProfile[]>([]);

  const [mode, setMode] = useState<QuestionMode>("friend");
  const [body, setBody] = useState(initialPrompt);
  const [pollOptionA, setPollOptionA] = useState("Coffee");
  const [pollOptionB, setPollOptionB] = useState("Matcha");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSuperAsk, setIsSuperAsk] = useState(false);
  const [sentSuccessText, setSentSuccessText] = useState<string | null>(null);
  const [multiMode, setMultiMode] = useState(false);
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedRecipient({
      username: recipientUsername,
      display_name: recipientDisplayName,
      avatar_url: recipientAvatar,
    });
    setPickerOpen(false);
    setRecipientQuery("");

    if (!allowRecipientPicker) return;

    let active = true;
    const token = getStoredToken();
    Promise.all([
      token
        ? voxaApi.getMyFollowing().catch(() => [] as UserPublicProfile[])
        : Promise.resolve([] as UserPublicProfile[]),
      voxaApi.listCreators().catch(() => [] as UserPublicProfile[]),
    ]).then(([following, creators]) => {
      if (!active) return;
      const seen = new Set<string>();
      const merged: UserPublicProfile[] = [];
      for (const u of [...following, ...creators]) {
        if (!u?.username || seen.has(u.username)) continue;
        seen.add(u.username);
        merged.push(u);
      }
      setCandidates(merged);

      // Default to a followed friend or discovered creator when opened from global "+"
      const firstOther = merged.find((u) => u.username !== recipientUsername);
      if (firstOther) {
        setSelectedRecipient({
          username: firstOther.username,
          display_name: firstOther.display_name,
          avatar_url: firstOther.avatar_url,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [
    isOpen,
    allowRecipientPicker,
    recipientUsername,
    recipientDisplayName,
    recipientAvatar,
  ]);

  const filteredCandidates = useMemo(() => {
    const q = recipientQuery.trim().replace(/^@/, "").toLowerCase();
    if (!q) return candidates.slice(0, 10);
    return candidates
      .filter(
        (c) =>
          c.username.toLowerCase().includes(q) ||
          c.display_name.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [candidates, recipientQuery]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalBody =
      mode === "versus" && !body.trim()
        ? `${pollOptionA} vs ${pollOptionB} — which one wins?`
        : body.trim();
    if (finalBody.length < 2) return;

    setSending(true);
    setFeedback(null);
    try {
      if (multiMode && selectedRecipients.length > 0) {
        const targets = selectedRecipients.slice(0, 50);
        const results = await Promise.allSettled(
          targets.map((username) =>
            voxaApi.submitQuestion({
              recipient_username: username,
              body: finalBody,
              is_anonymous: isAnonymous,
              question_mode: mode,
              is_super_ask: false,
              poll_option_a: mode === "versus" ? pollOptionA.trim() : undefined,
              poll_option_b: mode === "versus" ? pollOptionB.trim() : undefined,
            })
          )
        );
        const okCount = results.filter((r) => r.status === "fulfilled").length;
        playVoxaSfx("success");
        setBody("");
        setSelectedRecipients([]);
        if (onSentSuccess) onSentSuccess();
        setSentSuccessText(
          isAr
            ? `تم إرسال سؤالك إلى ${okCount} من ${targets.length} مستخدم!`
            : `Question sent to ${okCount} of ${targets.length} friends!`
        );
        return;
      }

      const res = await voxaApi.submitQuestion({
        recipient_username: selectedRecipient.username,
        body: finalBody,
        is_anonymous: isAnonymous,
        question_mode: mode,
        is_super_ask: isSuperAsk,
        poll_option_a: mode === "versus" ? pollOptionA.trim() : undefined,
        poll_option_b: mode === "versus" ? pollOptionB.trim() : undefined,
      });
      playVoxaSfx(isSuperAsk ? "coin" : "success");
      setBody("");
      setIsSuperAsk(false);
      if (onSentSuccess) onSentSuccess();
      setSentSuccessText(
        res.message ||
          (isAr
            ? `تم إرسال سؤالك إلى @${selectedRecipient.username}!`
            : `Question sent to @${selectedRecipient.username}!`)
      );
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error
          ? err.message
          : isAr
          ? "تعذر الإرسال حالياً"
          : "Could not send"
      );
    } finally {
      setSending(false);
    }
  };

  const handleRandomPrompt = () => {
    if (mode === "versus") {
      const pairs = isAr
        ? [
            ["السهر ليلاً", "الصباح الباكر", "السهر ليلاً أم الصباح الباكر — أيهما تفضّل؟"],
            ["رسالة صوتية 15ث", "رسالة نصية", "الرسائل الصوتية أم النصية — أيهما أصدق؟"],
            ["البحر صيفاً", "الجبال شتاءً", "عطلة على البحر أم في الجبال؟"],
          ]
        : [
            ["Late Night Owl", "Early Riser", "Night owl vs Early riser — which side are you on?"],
            ["Voice Notes", "Text Messages", "15s Voice Notes vs Texting — which shows real personality?"],
            ["Summer Beach", "Winter Mountains", "Beach vacation vs Mountain cabin?"],
          ];
      const pick = pairs[Math.floor(Math.random() * pairs.length)];
      setPollOptionA(pick[0]);
      setPollOptionB(pick[1]);
      setBody(pick[2]);
      return;
    }
    const pool = isAr ? RANDOM_ICEBREAKERS_AR : RANDOM_ICEBREAKERS_EN;
    setBody(pool[Math.floor(Math.random() * pool.length)]);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? "rtl" : "ltr"}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-voxa-pop"
      >
        {/* Top Bar with Recipient Info & Picker Trigger */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={
                voxaApi.resolveMediaUrl(selectedRecipient.avatar_url) ||
                `https://api.dicebear.com/9.x/glass/svg?seed=${selectedRecipient.username}`
              }
              alt={selectedRecipient.display_name}
              className="h-9 w-9 rounded-full border border-slate-200 object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-slate-900">
                {mode === "shoutout"
                  ? isAr
                    ? "بث سؤال جماعي"
                    : "Broadcast to Community"
                  : selectedRecipient.display_name}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <span className="truncate">
                  {mode === "shoutout"
                    ? isAr
                      ? "يُرسل للأعضاء النشطين معاً"
                      : "Sends to active community creators"
                    : `@${selectedRecipient.username}`}
                </span>
                {allowRecipientPicker && mode !== "shoutout" && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen((o) => !o)}
                    className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-[#FF5A36] hover:bg-orange-100 transition shrink-0"
                  >
                    <span>{isAr ? "تغيير" : "Change"}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${
                        pickerOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRandomPrompt}
            className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#FF5A36] hover:bg-orange-100 transition shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>{isAr ? "فكرة" : "Idea"}</span>
          </button>
        </div>

        {/* Inline Friend / Recipient Picker */}
        {allowRecipientPicker && pickerOpen && mode !== "shoutout" && (
          <div className="border-b border-slate-100 bg-slate-50/80 px-5 py-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                placeholder={
                  isAr
                    ? "ابحث باسم المستخدم @username..."
                    : "Search @username or name..."
                }
                className="w-full rounded-xl border border-slate-200 bg-white ps-8 pe-3 py-1.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#FF5A36] focus:outline-none"
              />
            </div>

            {filteredCandidates.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {filteredCandidates.map((c) => {
                  const active = c.username === selectedRecipient.username;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedRecipient({
                          username: c.username,
                          display_name: c.display_name,
                          avatar_url: c.avatar_url,
                        });
                        setPickerOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                        active
                          ? "border-[#FF5A36] bg-orange-50 text-[#FF5A36]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <img
                        src={
                          voxaApi.resolveMediaUrl(c.avatar_url) ||
                          `https://api.dicebear.com/9.x/glass/svg?seed=${c.username}`
                        }
                        alt={c.display_name}
                        className="h-4 w-4 rounded-full object-cover"
                      />
                      <span>@{c.username}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3 Mode Pills: Ask People (Shoutout) | Ask Friend | Versus */}
        <div className="flex items-center gap-2 bg-slate-50 px-5 py-3 border-b border-slate-100 overflow-x-auto">
          {(
            [
              {
                id: "friend",
                label: isAr ? "اسأل صديقاً" : "Ask Friend",
                icon: MessageCircleQuestion,
              },
              {
                id: "versus",
                label: isAr ? "تصويت مقارن" : "Versus Poll",
                icon: BarChart2,
              },
              {
                id: "shoutout",
                label: isAr ? "اسأل الجميع" : "Ask People",
                icon: Users,
              },
            ] as const
          ).map((m) => {
            const ModeIcon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (m.id === "versus" && !body) {
                    setBody(
                      isAr
                        ? "القهوة أم الماتشا — أيهما يفوز؟"
                        : "Coffee vs Matcha — which one wins?"
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                  mode === m.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <ModeIcon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {mode === "shoutout" && (
          <div className="bg-orange-50/80 border-b border-orange-100 px-5 py-2 flex items-center gap-2 text-[11px] font-bold text-[#FF5A36]">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isAr
                ? `سيصل سؤالك إلى @${selectedRecipient.username} وأعضاء المجتمع النشطين معاً.`
                : `Sends your question to @${selectedRecipient.username} + active community members!`}
            </span>
          </div>
        )}

        {/* Text Area + Optional Versus Option A / Option B Inputs */}
        {/* Sent Success Celebration Screen */}
        {sentSuccessText ? (
          <div className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl">
              ✅
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-slate-900">
                {isAr ? "تم إرسال سؤالك بنجاح!" : "Question Sent!"}
              </h3>
              <p className="text-xs font-semibold text-slate-500">
                {sentSuccessText}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSentSuccessText(null)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
              >
                {isAr ? "اسأل سؤالاً آخر" : "Ask Another"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSentSuccessText(null);
                  onClose();
                }}
                className="rounded-full bg-[#FF5A36] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#e84e2c] transition"
              >
                {isAr ? "تم" : "Done"}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5">
          <textarea
            rows={mode === "versus" ? 3 : 5}
            maxLength={300}
            dir="auto"
            autoFocus
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              mode === "shoutout"
                ? isAr
                  ? "اكتب سؤالاً جماعياً للمجتمع..."
                  : "Ask people nearby a shoutout question..."
                : mode === "versus"
                ? isAr
                  ? "اكتب سؤال التصويت..."
                  : "Ask a Versus Poll question..."
                : isAr
                ? `اسأل @${selectedRecipient.username} أي شيء...`
                : `Ask @${selectedRecipient.username} anything...`
            }
            className="w-full resize-none border-0 bg-transparent text-base sm:text-lg font-bold text-slate-900 placeholder-slate-400 focus:outline-none"
          />

          {/* Interactive Versus Poll Option A & Option B Editor */}
          {mode === "versus" && (
            <div className="my-2 grid grid-cols-2 gap-2.5 rounded-2xl bg-rose-50/60 p-3 border border-rose-200/70">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-rose-600 mb-1">
                  {isAr ? "الخيار الأول (A)" : "Option A"}
                </label>
                <input
                  type="text"
                  required
                  dir="auto"
                  maxLength={45}
                  value={pollOptionA}
                  onChange={(e) => setPollOptionA(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-[#FF3B5C] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#FF5A36] mb-1">
                  {isAr ? "الخيار الثاني (B)" : "Option B"}
                </label>
                <input
                  type="text"
                  required
                  dir="auto"
                  maxLength={45}
                  value={pollOptionB}
                  onChange={(e) => setPollOptionB(e.target.value)}
                  className="w-full rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-[#FF5A36] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Word Starter Bar */}
          <div className="my-3 grid grid-cols-3 divide-x rtl:divide-x-reverse divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-500">
            {(isAr ? ["ماذا ", "متى ", "لماذا "] : ["What ", "When ", "Why "]).map(
              (prefix) => (
                <button
                  key={prefix}
                  type="button"
                  onClick={() => setBody((prev) => (prev ? prev : prefix))}
                  className="py-2 hover:bg-slate-100 hover:text-slate-900 transition"
                >
                  {prefix.trim()}
                </button>
              )
            )}
          </div>

          {/* VIP Super Ask Toggle (25 Coins) */}
          <button
            type="button"
            onClick={() => setIsSuperAsk(!isSuperAsk)}
            className={`mb-3 flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition ${
              isSuperAsk
                ? "border-amber-400 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 text-slate-900 shadow-xs"
                : "border-slate-200 bg-slate-50/70 text-slate-600 hover:border-amber-300"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Crown
                className={`h-4 w-4 ${
                  isSuperAsk
                    ? "text-amber-500 fill-amber-400"
                    : "text-slate-400"
                }`}
              />
              <span>
                {isAr
                  ? "سؤال VIP مميز (يثبّت أعلى الصندوق)"
                  : "VIP Super Ask (Pins to Top of Inbox)"}
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                isSuperAsk
                  ? "bg-[#FF5A36] text-white"
                  : "bg-slate-200/80 text-slate-700"
              }`}
            >
              <span>25</span>
              <Flame className="h-3 w-3" />
            </span>
          </button>

          {feedback && (
            <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-700">
              {feedback}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span
              className={`text-xs font-mono font-bold ${
                300 - body.length === 0
                  ? "text-[#FF5A36]"
                  : 300 - body.length <= 30
                  ? "text-amber-600"
                  : "text-slate-400"
              }`}
            >
              {300 - body.length}
            </span>

            <button
              type="button"
              onClick={() => setIsAnonymous(!isAnonymous)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                isAnonymous
                  ? "border-slate-300 bg-slate-100 text-slate-800"
                  : "border-orange-200 bg-orange-50 text-[#FF5A36]"
              }`}
            >
              <span>
                {isAnonymous
                  ? isAr
                    ? "مجهول"
                    : "Anonymous"
                  : isAr
                  ? "علني"
                  : "Public"}
              </span>
              <IncognitoAvatar size="sm" />
            </button>

            <button
              type="submit"
              disabled={
                sending || (mode !== "versus" && body.trim().length < 2)
              }
              aria-label="Send question"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-tr from-[#FF3B5C] to-[#FF7A36] text-white shadow-md shadow-[#FF5A36]/30 hover:brightness-105 disabled:opacity-40 transition active:scale-95"
            >
              <Send className="h-4 w-4 ml-0.5" />
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
