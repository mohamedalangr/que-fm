import Link from "next/link";
import { Home, MessageCircleQuestion } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[68vh] max-w-md flex-col items-center justify-center text-center">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 shadow-sm space-y-4 animate-voxa-pop">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A36]">
          <MessageCircleQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">
          Page Not Found (404)
        </h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          That Voxa link or page doesn&apos;t exist. Head back to the Community
          Wall or claim your own{" "}
          <span className="font-bold text-[#FF5A36]">voxa.fm/@username</span>.
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <Link
            href="/wall"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5A36] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Back to Wall</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 transition"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
