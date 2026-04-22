"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart } from "lucide-react";
import { togglePick } from "@/app/actions/pick";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";

export type FeedPhoto = {
  id: string;
  imageUrl: string | null;
  title: string | null;
  camera_model: string | null;
  f_number: number | null;
  shutter_speed: string | null;
  iso: number | null;
  focal_length_mm: number | null;
  width: number | null;
  height: number | null;
  posterId: string;
  posterName: string | null;
  posterAvatarUrl: string | null;
  pickCount: number;
  isPicked: boolean;
};

function PosterAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    return (
      <Image src={avatarUrl} alt={name} width={24} height={24} className="rounded-full object-cover" />
    );
  }
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e8e4df] text-[10px] font-medium text-[#555]">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function FeedSlide({ photo, myProfileId }: { photo: FeedPhoto; myProfileId: string | null }) {
  const [picked, setPicked] = useState(photo.isPicked);
  const [count, setCount] = useState(photo.pickCount);
  const [loading, setLoading] = useState(false);
  const [showLoginHint, setShowLoginHint] = useState(false);

  const handlePick = async () => {
    if (!myProfileId) {
      setShowLoginHint(true);
      setTimeout(() => setShowLoginHint(false), 3000);
      return;
    }
    const newPicked = !picked;
    const newCount = newPicked ? count + 1 : Math.max(0, count - 1);
    setPicked(newPicked);
    setCount(newCount);
    setLoading(true);
    try {
      const result = await togglePick(photo.id);
      if (result.error) {
        setPicked(!newPicked);
        setCount(count);
      } else {
        setPicked(result.picked);
        setCount(result.count);
      }
    } finally {
      setLoading(false);
    }
  };

  const posterName = photo.posterName ?? "匿名";

  return (
    <div className="flex h-[calc(100dvh-4rem)] w-full shrink-0 snap-start flex-col items-center justify-center gap-4 px-4 py-6">
      {/* Polaroid card */}
      <div className="w-full max-w-sm bg-white p-3 pb-4 shadow-2xl">
        <div
          className="relative w-full overflow-hidden bg-[#e8e4df]"
          style={{ height: "min(calc(62dvh - 80px), 480px)" }}
        >
          {photo.imageUrl ? (
            <Image
              src={photo.imageUrl}
              alt={photo.title ?? "photo"}
              fill
              sizes="(min-width: 640px) 384px, 90vw"
              className="object-contain"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
          )}
        </div>
        <div className="mt-2 px-1 text-center">
          {photo.title && (
            <p className="truncate text-sm font-medium text-[#333]">{photo.title}</p>
          )}
          <PolaroidCaption model={photo.camera_model} specs={buildSpecs(photo)} size="sm" />
        </div>
      </div>

      {/* Action bar */}
      <div className="flex w-full max-w-sm items-center justify-between px-1">
        <Link
          href={`/u/${photo.posterId}`}
          className="flex items-center gap-2 rounded-full px-2 py-1 transition hover:bg-white/10"
        >
          <PosterAvatar name={posterName} avatarUrl={photo.posterAvatarUrl} />
          <span className="text-sm text-[#ece8e1]">{posterName}</span>
        </Link>

        <div className="flex flex-col items-center gap-0.5">
          <button
            type="button"
            onClick={handlePick}
            disabled={loading}
            aria-label="Pick"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              picked
                ? "bg-red-500/20 text-red-400"
                : "bg-white/10 text-[#7a756d] hover:bg-white/20 hover:text-[#ece8e1]"
            } disabled:opacity-60`}
          >
            <Heart className={`h-5 w-5 ${picked ? "fill-red-400" : ""}`} />
          </button>
          <span className="text-xs text-[#7a756d]">{count > 0 ? count : ""}</span>
        </div>
      </div>

      {/* Login hint */}
      {showLoginHint && (
        <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#121214] px-4 py-3 text-center">
          <p className="text-sm text-[#ece8e1]">Pickにはログインが必要です</p>
          <Link href="/sign-in" className="mt-1 inline-block text-xs text-[#d4b16a] underline underline-offset-2">
            ログイン
          </Link>
        </div>
      )}
    </div>
  );
}

export function FeedClient({ photos, myProfileId }: { photos: FeedPhoto[]; myProfileId: string | null }) {
  if (photos.length === 0) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] items-center justify-center">
        <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-4rem)] snap-y snap-mandatory overflow-y-scroll">
      {photos.map((photo) => (
        <FeedSlide key={photo.id} photo={photo} myProfileId={myProfileId} />
      ))}
    </div>
  );
}
