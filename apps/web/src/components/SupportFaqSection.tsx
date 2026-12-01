"use client";

import React, { useState } from "react";
import { ChevronDown, HelpCircle, Mail, Search, Send } from "lucide-react";
import { AUTH_USER_KEY, voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";

const FAQ_ITEMS = [
  {
    q: "Is Que.fm really anonymous?",
    qAr: "هل Que.fm مجهول الهوية فعلاً؟",
    a: "Yes! When someone sends an anonymous question, their identity is never shown to the creator — while our Smart Vibe Shield still blocks spam bots and abusive messages automatically.",
    aAr: "نعم! عند إرسال سؤال مجهول لا تظهر هوية المرسل لصاحب الحساب، بينما يحمي درع Vibe Shield الذكي صندوق الوارد من البوتات والرسائل المسيئة.",
  },
  {
    q: "How do 15-second voice replies work?",
    qAr: "كيف تعمل الردود الصوتية لمدة 15 ثانية؟",
    a: "Creators can record a crisp 15-second voice note directly from the web or mobile app. Every voice reply renders with an interactive waveform player and can be shared as a Story Card.",
    aAr: "يمكن لصناع المحتوى تسجيل ملاحظة صوتية لمدة 15 ثانية مباشرة من الموقع أو التطبيق، وتظهر بموجة صوتية تفاعلية قابلة للمشاركة كبطاقة ستوري.",
  },
  {
    q: "How can I earn the Que.fm Verified Seal?",
    qAr: "كيف أحصل على شارة التوثيق الرسمية في Que.fm؟",
    a: "Complete your profile milestones in Settings and submit a Verified Seal request with your social link — our Platform Controller team reviews and grants the official scalloped Que.fm seal.",
    aAr: "أكمل متطلبات ملفك الشخصي من الإعدادات وقدّم طلب التوثيق مع رابط حسابك، وسيقوم فريق الإدارة بمراجعته ومنحك شارة Que.fm الرسمية.",
  },
  {
    q: "Can I contact Admin even without an account?",
    qAr: "هل يمكنني مراسلة الإدارة بدون حساب؟",
    a: "Yes! Use the Inquiry form right next to this FAQ. You'll receive a tracking code (like VOXA-4829) so you can check the Admin's reply anytime.",
    aAr: "نعم! استخدم نموذج الاستفسار بجانب هذه الأسئلة، وستحصل على رمز تتبع (مثل VOXA-4829) لمتابعة رد الإدارة في أي وقت.",
  },
];

export function SupportFaqSection() {
  const { lang } = useVoxaLang();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mode, setMode] = useState<"send" | "track">("send");

  const storedUser = (() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(AUTH_USER_KEY);
      return raw ? (JSON.parse(raw) as { display_name?: string; username?: string }) : null;
    } catch {
      return null;
    }
  })();
  const [name, setName] = useState(storedUser?.display_name || "");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("General Question");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [trackCode, setTrackCode] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackedResult, setTrackedResult] = useState<{
    tracking_code: string;
    name: string;
    topic: string;
    message: string;
    status: string;
    admin_reply: string;
    replied_by: string;
  } | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    setCreatedCode(null);
    try {
      const res = await voxaApi.submitSupportInquiry({
        name: name.trim(),
        email: email.trim() || undefined,
        topic,
        message: message.trim(),
        username: storedUser?.username || "",
      });
      setCreatedCode(res.tracking_code);
      setTrackCode(res.tracking_code);
      setMessage("");
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Could not send inquiry"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTracking(true);
    setTrackError(null);
    setTrackedResult(null);
    try {
      const res = await voxaApi.trackSupportInquiry(trackCode.trim());
      setTrackedResult(res);
    } catch (err: unknown) {
      setTrackError(
        err instanceof Error ? err.message : "Inquiry not found"
      );
    } finally {
      setTracking(false);
    }
  };

  return (
    <section
      id="support-faq"
      className="mx-auto mt-10 sm:mt-14 w-full max-w-5xl px-0 sm:px-2 pb-12 sm:pb-16 grid gap-5 sm:gap-6 md:grid-cols-2"
    >
      {/* Left: Platform FAQ Accordion */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 mb-2">
          <HelpCircle className="h-5 w-5 text-[#FF5A36] shrink-0" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {lang === "ar" ? "الأسئلة الشائعة عن Que.fm" : "Frequently Asked Questions"}
          </h2>
        </div>

        <div className="space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start text-xs font-extrabold text-slate-900 hover:bg-slate-100/70 transition"
                >
                  <span>{lang === "ar" ? item.qAr : item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? "rotate-180 text-[#FF5A36]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-200/70 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600">
                    {lang === "ar" ? item.aAr : item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Guest & User Inquiry Form + Reply Tracker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <Mail className="h-5 w-5 text-[#FF5A36] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 whitespace-nowrap">
              {lang === "ar" ? "تواصل مع الإدارة" : "Contact Support"}
            </h2>
          </div>

          <div className="inline-flex shrink-0 rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode("send")}
              className={`whitespace-nowrap rounded-full px-3 py-1 transition ${
                mode === "send"
                  ? "bg-white text-[#FF5A36] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lang === "ar" ? "إرسال رسالة" : "Send Inquiry"}
            </button>
            <button
              type="button"
              onClick={() => setMode("track")}
              className={`whitespace-nowrap rounded-full px-3 py-1 transition ${
                mode === "track"
                  ? "bg-white text-[#FF5A36] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lang === "ar" ? "متابعة الرد" : "Check Reply"}
            </button>
          </div>
        </div>

        {mode === "send" ? (
          <form onSubmit={handleSubmitInquiry} className="space-y-3">
            <p className="text-xs text-slate-500">
              {lang === "ar"
                ? "سواء كان لديك حساب أم لا، أرسل استفسارك مباشرة للإدارة واحصل على رمز متابعة لقراءة الرد."
                : "Users and guests can message our Admin team directly. Save your tracking code to read the reply anytime."}
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                minLength={2}
                placeholder={lang === "ar" ? "اسمك" : "Your Name"}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />
              <input
                type="email"
                placeholder={lang === "ar" ? "البريد (اختياري)" : "Email (optional)"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            >
              <option value="General Question">General Question</option>
              <option value="Account & Login Help">Account & Login Help</option>
              <option value="Safety & Moderation">Safety & Moderation</option>
              <option value="Partnership / Business">Partnership / Business</option>
            </select>

            <textarea
              required
              minLength={5}
              rows={3}
              placeholder={
                lang === "ar"
                  ? "اكتب سؤالك أو استفسارك هنا..."
                  : "Write your question or inquiry here..."
              }
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
            />

            {formError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            {createdCode && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 space-y-1">
                <div className="font-black">
                  ✓ Inquiry Sent! Tracking Code: <span className="font-mono">{createdCode}</span>
                </div>
                <div>
                  Save this code and use the <strong>Check Reply</strong> tab to read the Admin&apos;s response!
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? "Sending..." : "Send to Admin"}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <form onSubmit={handleTrack} className="flex gap-2">
              <input
                type="text"
                required
                placeholder="Enter code (e.g. VOXA-4829)"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-[#FF5A36] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={tracking}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 transition"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{tracking ? "..." : "Check"}</span>
              </button>
            </form>

            {trackError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-semibold text-rose-700">
                {trackError}
              </div>
            )}

            {trackedResult && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-slate-900">
                    {trackedResult.tracking_code}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      trackedResult.admin_reply
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {trackedResult.admin_reply ? "Replied ✓" : "Open ⏳"}
                  </span>
                </div>
                <div className="text-slate-600">
                  <span className="font-bold text-slate-800">Your message: </span>
                  {trackedResult.message}
                </div>
                {trackedResult.admin_reply ? (
                  <div className="rounded-xl bg-white border border-emerald-200 p-3 text-slate-800">
                    <div className="text-[10px] font-black uppercase text-emerald-600 mb-1">
                      Official Admin Reply (@{trackedResult.replied_by})
                    </div>
                    <p className="font-medium leading-relaxed">
                      {trackedResult.admin_reply}
                    </p>
                  </div>
                ) : (
                  <div className="text-[11px] font-semibold text-amber-700">
                    ⏳ Our Admin team has received your inquiry and will reply soon.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
