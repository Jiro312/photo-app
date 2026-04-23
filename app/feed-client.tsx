"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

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

function FeedSlide({
  photo,
  myProfileId,
}: {
  photo: FeedPhoto;
  myProfileId: string | null;
}) {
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
    setPicked(newPicked);
    setCount((c) => (newPicked ? c + 1 : Math.max(0, c - 1)));
    setLoading(true);
    try {
      const result = await togglePick(photo.id);
      if (result.error) {
        setPicked(!newPicked);
        setCount(photo.pickCount);
      } else {
        setPicked(result.picked);
        setCount(result.count);
      }
    } finally {
      setLoading(false);
    }
  };

  const posterName = photo.posterName ?? "No Name";

  return (
    <div className="feed-slide flex flex-col items-center justify-center gap-4 px-4 py-6">
      {/* Polaroid card */}
      <div className="w-full max-w-sm bg-white px-3 pb-4 pt-3 shadow-2xl">
        <div
          className="relative w-full overflow-hidden bg-[#e8e4df]"
          style={{
            aspectRatio: photo.width && photo.height ? `${photo.width} / ${photo.height}` : "3 / 4",
            maxHeight: "min(60dvh, 460px)",
          }}
        >
          {photo.imageUrl ? (
            <Image
              src={photo.imageUrl}
              alt={photo.title ?? "photo"}
              fill
              sizes="(min-width: 640px) 384px, 90vw"
              className="object-cover"
              priority={false}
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
            <Heart className={`h-5 w-5 transition-transform ${picked ? "fill-red-400 scale-110" : ""}`} />
          </button>
          {count > 0 && <span className="text-xs text-[#7a756d]">{count}</span>}
        </div>
      </div>

      {/* Login hint */}
      {showLoginHint && (
        <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#121214] px-4 py-3 text-center">
          <p className="text-sm text-[#ece8e1]">Pickにはログインが必要です</p>
          <Link
            href="/sign-in"
            className="mt-1 inline-block text-xs text-[#d4b16a] underline underline-offset-2"
          >
            ログイン
          </Link>
        </div>
      )}
    </div>
  );
}

export function FeedClient({
  photos,
  myProfileId,
}: {
  photos: FeedPhoto[];
  myProfileId: string | null;
}) {
  // SSR と初期描画はサーバーの順序をそのまま使い、マウント後に再シャッフル
  const [displayed, setDisplayed] = useState<FeedPhoto[]>(photos);

  useEffect(() => {
    setDisplayed(shuffle(photos));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentIdxRef = useRef(0);
  const isScrollingRef = useRef(false);
  const appendingRef = useRef(false);
  const poolRef = useRef(photos);

  // Keep pool in sync if parent re-renders
  useEffect(() => {
    poolRef.current = photos;
  }, [photos]);

  // Wheel: move exactly 1 slide at a time on desktop
  useEffect(() => {
    const c = containerRef.current;
    if (!c) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (isScrollingRef.current) return;

      const dir = e.deltaY > 0 ? 1 : -1;
      const max = c.querySelectorAll(".feed-slide").length - 1;
      const next = Math.max(0, Math.min(max, currentIdxRef.current + dir));
      if (next === currentIdxRef.current) return;

      isScrollingRef.current = true;
      currentIdxRef.current = next;
      c.scrollTo({ top: next * c.clientHeight, behavior: "smooth" });
      setTimeout(() => { isScrollingRef.current = false; }, 700);
    };

    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  // Track scroll position + trigger infinite scroll
  const onScroll = useCallback(() => {
    const c = containerRef.current;
    if (!c) return;
    const idx = Math.round(c.scrollTop / c.clientHeight);
    currentIdxRef.current = idx;

    const total = c.querySelectorAll(".feed-slide").length;
    if (idx >= total - 4 && !appendingRef.current && poolRef.current.length > 0) {
      appendingRef.current = true;
      setDisplayed((prev) => [...prev, ...shuffle(poolRef.current)]);
      setTimeout(() => { appendingRef.current = false; }, 800);
    }
  }, []);

  useEffect(() => {
    const c = containerRef.current;
    if (!c) return;
    c.addEventListener("scroll", onScroll, { passive: true });
    return () => c.removeEventListener("scroll", onScroll);
  }, [onScroll]);

  if (photos.length === 0) {
    return (
      <div className="feed-container flex items-center justify-center">
        <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="feed-container">
      {displayed.map((photo, i) => (
        <FeedSlide key={`${photo.id}-${i}`} photo={photo} myProfileId={myProfileId} />
      ))}
    </div>
  );
}
