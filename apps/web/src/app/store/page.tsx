"use client";

import React, { useEffect, useState } from "react";
import { voxaApi } from "@/lib/api";
import { useVoxaLang } from "@/lib/i18n";

type Pack = {
  id: string;
  title: string;
  coins: number;
  amount_egp: number;
  badge: string;
};

export default function StorePage() {
  const { lang } = useVoxaLang();
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPacks = () => {
    setLoading(true);
    setErrorMsg(null);
    voxaApi
      .getPaymentPacks()
      .then((res) => setPacks(res.packs || []))
      .catch(() => {
        setPacks([]);
        setErrorMsg(
          lang === "ar"
            ? "تعذر تحميل الباقات حالياً. اضغط للمحاولة مجدداً."
            : "Could not load coin packs right now. Tap to retry."
        );
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPacks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBuy = async (packId: string) => {
    setBuyingId(packId);
    setErrorMsg(null);
    try {
      const res = await voxaApi.createPaymobCheckout(packId);
      if (res.checkout_url) {
        window.location.href = res.checkout_url;
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === "ar"
          ? "تعذر بدء الدفع حالياً."
          : "Could not start checkout right now."
      );
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-black text-slate-900">
              {lang === "ar" ? "متجر عملات Que.fm" : "Que.fm Coin Store"}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {lang === "ar"
                ? "اشحن عملاتك لدعم المبدعين، فتح الإجابات السرية، وتفعيل VIP عبر Paymob (فيزا / ميزة / محافظ)."
                : "Top up Flame Coins to tip creators, unlock Secret Answers, and activate VIP via Paymob (Cards, Meeza & Wallets)."}
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
            🔥 EGP · Paymob
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {packs.map((pack) => (
            <div
              key={pack.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {pack.title}
                  </span>
                  <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF5A36]">
                    {pack.badge}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-500">
                  +{pack.coins} {lang === "ar" ? "عملة" : "Flame Coins"}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <span className="text-lg font-black text-slate-900">
                  {pack.amount_egp} EGP
                </span>
                <button
                  type="button"
                  disabled={buyingId === pack.id}
                  onClick={() => handleBuy(pack.id)}
                  className="rounded-full bg-[#FF5A36] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#e84e2c] disabled:opacity-50 transition"
                >
                  {buyingId === pack.id
                    ? lang === "ar"
                      ? "جاري التحويل..."
                      : "Redirecting..."
                    : lang === "ar"
                    ? "شراء الآن"
                    : "Buy Now"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
