import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { auth } from "@clerk/nextjs/server";
import { getMyPhotos } from "@/app/actions/profile";
import { AnalyticsClient } from "./analytics-client";

export const metadata: Metadata = {
  title: "撮影分析",
  description: "投稿写真の EXIF から撮影傾向を可視化。焦点距離・ISO・F値・カレンダーヒートマップ。",
};

export default async function AnalyticsPage() {
  const { userId } = await auth();
  const photos = userId ? await getMyPhotos() : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <header className="mb-10 max-w-3xl">
        <p className="mb-3 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-[#d4b16a]">
          <BarChart3 className="h-3.5 w-3.5" aria-hidden />
          Shooting Analytics
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[#f7f4ef] sm:text-4xl">
          撮影 DNA
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#b8b3ab]">
          {userId
            ? "投稿した写真の EXIF データから、あなたの撮影スタイルを自動分析します。"
            : "ログインすると投稿写真から自動集計します。ローカルファイルはゲストでも解析できます。"}
        </p>
      </header>

      <AnalyticsClient photos={photos} />
    </div>
  );
}
