import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { getMyPhotos } from "@/app/actions/profile";
import { AnalyticsClient } from "./analytics-client";

export const unstable_instant = { prefetch: "static" };

export const metadata: Metadata = {
  title: "撮影分析",
  description: "投稿写真の EXIF から撮影傾向を可視化。",
};

export default async function AnalyticsPage() {
  const { userId } = await auth();
  const photos = userId ? await getMyPhotos() : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <AnalyticsClient photos={photos} />
    </div>
  );
}
