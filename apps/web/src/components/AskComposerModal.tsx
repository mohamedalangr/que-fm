"use client";

import React, { useState } from "react";
import { QuestionMode } from "@voxa/shared";
import { Crown, Send, Shuffle, Users, X } from "lucide-react";
import { voxaApi } from "@/lib/api";
import { playVoxaSfx } from "@/lib/sfx";
import { IncognitoAvatar } from "./IncognitoAvatar";

interface AskComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipientUsername?: string;
  recipientDisplayName?: string;
  recipientAvatar?: string | null;
  initialPrompt?: string;
  onSentSuccess?: () => void;
}

const RANDOM_ICEBREAKERS = [
  "How many times have you fallen in love?",
  "What has life taught you so far?",
  "If you had one wish right now, what would you wish for?",
  "What is your favorite sound in the world?",
  "What is it like to fall in love with your best friend?",
  "Coffee vs Matcha — which one wins?",
];

export function AskComposerModal({
  isOpen,
  onClose,
  recipientUsername = "layla",
  recipientDisplayName = "Layla Al-Mansoor",
  recipientAvatar,
  initialPrompt = "",
  onSentSuccess,
}: AskComposerModalProps) {
  const [mode, setMode] = useState<QuestionMode>("friend");
  const [body, setBody] = useState(initialPrompt);
  const [pollOptionA, setPollOptionA] = useState("Coffee ☕");
  const [pollOptionB, setPollOptionB] = useState("Matcha 🍵");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [isSuperAsk, setIsSuperAsk] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      const res = await voxaApi.submitQuestion({
        recipient_username: recipientUsername,
        body: finalBody,
        is_anonymous: isAnonymous,
        question_mode: mode,
        is_super_ask: isSuperAsk,
        poll_option_a: mode === "versus" ? pollOptionA.trim() : undefined,
        poll_option_b: mode === "versus" ? pollOptionB.trim() : undefined,
      });
      playVoxaSfx(isSuperAsk ? "coin" : "success");
      setFeedback(res.message);
      setBody("");
      setIsSuperAsk(false);
      if (onSentSuccess) onSentSuccess();
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 1400);
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Could not send");
    } finally {
      setSending(false);
    }
  };

  const handleRandomPrompt = () => {
    if (mode === "versus") {
      const pairs = [
        ["Late Night Owl 🌙", "Early Riser ☀️", "Night owl vs Early riser — which side are you on?"],
        ["Voice Notes 🎙️", "Text Messages 💬", "15s Voice Notes vs Texting — which shows real personality?"],
        ["Summer Beach 🏖️", "Winter Mountains 🏔️", "Beach vacation vs Mountain cabin?"],
      ];
      const pick = pairs[Math.floor(Math.random() * pairs.length)];
      setPollOptionA(pick[0]);
      setPollOptionB(pick[1]);
      setBody(pick[2]);
      return;
    }
    const next =
      RANDOM_ICEBREAKERS[Math.floor(Math.random() * RANDOM_ICEBREAKERS.length)];
    setBody(next);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-voxa-pop"
      >
        {/* Top Bar with Recipient Info */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={
                voxaApi.resolveMediaUrl(recipientAvatar) ||
                `https://api.dicebear.com/9.x/glass/svg?seed=${recipientUsername}`
              }
              alt={recipientDisplayName}
              className="h-9 w-9 rounded-full border border-slate-200 object-cover"
            />
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                {mode === "shoutout"
                  ? "Broadcast to People Nearby"
                  : recipientDisplayName}
              </div>
              <div className="text-[11px] font-semibold text-slate-400">
                {mode === "shoutout"
                  ? "Sends to active community creators at once"
                  : `@${recipientUsername}`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRandomPrompt}
            className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#FF5A36] hover:bg-orange-100 transition"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Idea</span>
          </button>
        </div>

        {/* 3 Mode Pills: 👋 Ask people (Shoutout) | ❓ Ask Friend | ❤️❤️ Versus */}
        <div className="flex items-center gap-2 bg-slate-50 px-5 py-3 border-b border-slate-100">
          {(
            [
              { id: "shoutout", label: "👋 Ask people" },
              { id: "friend", label: "❓ Ask Friend" },
              { id: "versus", label: "❤️❤️ Versus" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                if (m.id === "versus" && !body) {
                  setBody("Coffee ☕ vs Matcha 🍵 — which one wins forever?");
                }
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                mode === m.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === "shoutout" && (
          <div className="bg-orange-50/80 border-b border-orange-100 px-5 py-2 flex items-center gap-2 text-[11px] font-bold text-[#FF5A36]">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>
              Shoutout sends your question to @{recipientUsername} + active
              community members at the same time!
            </span>
          </div>
        )}

        {/* Text Area + Optional Versus Option A / Option B Inputs */}
        <form onSubmit={handleSubmit} className="p-5">
          <textarea
            rows={mode === "versus" ? 3 : 4}
            maxLength={300}
            autoFocus
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              mode === "shoutout"
                ? "Ask people nearby a shoutout question..."
                : mode === "versus"
                ? "Ask a Versus Poll question..."
                : `How many times have you fallen in love?`
            }
            className="w-full resize-none border-0 bg-transparent text-lg font-extrabold text-slate-900 placeholder-slate-300 focus:outline-none"
          />

          {/* Interactive Versus Poll Option A & Option B Editor */}
          {mode === "versus" && (
            <div className="my-2 grid grid-cols-2 gap-2.5 rounded-2xl bg-rose-50/60 p-3 border border-rose-200/70">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-rose-500 mb-1">
                  ❤️ Option A
                </label>
                <input
                  type="text"
                  required
                  maxLength={45}
                  value={pollOptionA}
                  onChange={(e) => setPollOptionA(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-900 focus:border-[#FF3B5C] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-[#FF5A36] mb-1">
                  🔥 Option B
                </label>
                <input
                  type="text"
                  required
                  maxLength={45}
                  value={pollOptionB}
                  onChange={(e) => setPollOptionB(e.target.value)}
                  className="w-full rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-900 focus:border-[#FF5A36] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Word Starter Bar ("What | When | Why") */}
          <div className="my-3 grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-500">
            {(["What ", "When ", "Why "] as const).map((prefix) => (
              <button
                key={prefix}
                type="button"
                onClick={() => setBody((prev) => (prev ? prev : prefix))}
                className="py-2 hover:bg-slate-100 hover:text-slate-900 transition"
              >
                {prefix.trim()}
              </button>
            ))}
          </div>

          {/* Enhancement 2: VIP Super Ask Toggle (25 🔥 Coins) */}
          <button
            type="button"
            onClick={() => setIsSuperAsk(!isSuperAsk)}
            className={`mb-3 flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold transition ${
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
              <span>👑 VIP Super Ask (Pins to Top of Inbox)</span>
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                isSuperAsk
                  ? "bg-[#FF5A36] text-white"
                  : "bg-slate-200/80 text-slate-700"
              }`}
            >
              25 🔥 Coins
            </span>
          </button>

          {feedback && (
            <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-700">
              {feedback}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-mono font-bold text-slate-400">
              {300 - body.length}
            </span>

            <button
              type="button"
              onClick={() => setIsAnonymous(!isAnonymous)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-extrabold transition ${
                isAnonymous
                  ? "border-slate-300 bg-slate-100 text-slate-800"
                  : "border-orange-200 bg-orange-50 text-[#FF5A36]"
              }`}
            >
              <span>{isAnonymous ? "Anonym" : "Public"}</span>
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
      </div>
    </div>
  );
}
