"use client";

import { useState } from "react";
import { X, Zap, Check, Loader2 } from "lucide-react";

type Props = { open: boolean; onClose: () => void };

export function UpgradeModal({ open, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpgrade = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "エラーが発生しました");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラーが発生しました");
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-sm rounded-3xl border border-white/10 bg-[#0a0a0b] p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 text-[#7a756d] transition-colors hover:text-[#ece8e1]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Badge */}
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ece8e1]">
            <Zap className="h-4 w-4 text-[#0a0a0b]" />
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[#ece8e1]">
            Pro プラン
          </span>
        </div>

        <p className="mb-1 text-2xl font-bold text-[#ece8e1]">¥480</p>
        <p className="mb-6 text-xs text-[#7a756d]">月額（税込）</p>

        <ul className="mb-8 space-y-3">
          {[
            "写真を無制限にアップロード",
            "高解像度ストレージ",
            "ポートフォリオを無制限に公開",
          ].map((feat) => (
            <li key={feat} className="flex items-center gap-2 text-sm text-[#ece8e1]">
              <Check className="h-4 w-4 flex-shrink-0 text-green-400" />
              {feat}
            </li>
          ))}
        </ul>

        {error && (
          <p className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleUpgrade}
          disabled={loading}
          className="w-full rounded-2xl bg-[#ece8e1] py-3 text-sm font-semibold text-[#0a0a0b] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              処理中...
            </span>
          ) : (
            "今すぐアップグレード"
          )}
        </button>

        <p className="mt-4 text-center text-[10px] text-[#7a756d]">
          Stripe で安全に決済。いつでもキャンセル可能。
        </p>
      </div>
    </div>
  );
}
