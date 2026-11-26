"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, MessageCircleQuestion } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center text-center px-4">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF5A36] text-white shadow-lg shadow-[#FF5A36]/25">
        <MessageCircleQuestion className="h-7 w-7" />
      </div>
      <h1 className="text-3xl font-black text-slate-900 mb-2">
        Page Not Found (404)
      </h1>
      <p className="text-sm text-slate-500 max-w-sm mb-6">
        The page or link you followed doesn&apos;t exist yet. Head back to
        Voxa.fm or explore the Community Wall!
      </p>
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#FF5A36] px-6 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#e94d2b] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
        <Link
          href="/wall"
          className="rounded-full border border-slate-200 bg-white px-6 py-3 text-xs font-extrabold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
        >
          Explore Wall
        </Link>
      </div>
    </div>
  );
}
