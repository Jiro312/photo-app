"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Grid3X3, Heart, ImageOff, LayoutGrid, LibraryBig, UserMinus, UserPlus } from "lucide-react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { ProfileHeader } from "@/components/profile-header";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";
import type { PublicProfile, ProfilePhoto } from "@/app/actions/profile";
import type { PickedPhoto } from "@/app/actions/pick";
import { toggleFollow } from "@/app/actions/follow";

// ── Album helpers ────────────────────────────────────────────
type AlbumPhoto = { id: string; imageUrl: string | null; title: string | null; camera_model: string | null; width: number | null; height: number | null };
type Album = { cameraModel: string; photos: AlbumPhoto[] };

const STACK_MAX = 5;
const DEFAULT_ROTATIONS = [-5, -2, 1, 3.5, -3];

function useCardWidth() {
  const [cardW, setCardW] = useState(180);
  useEffect(() => {
    const update = () => setCardW(window.innerWidth >= 768 ? 240 : 180);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return cardW;
}

function getStackTransform(i: number, n: number, hovered: boolean): string {
  if (!hovered || n === 1) {
    return `rotate(${DEFAULT_ROTATIONS[i % DEFAULT_ROTATIONS.length]}deg) translateY(${i * -3}px)`;
  }
  const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
  return `rotate(${t * 24}deg) translateX(${t * 36}px) translateY(${Math.abs(t) * -12}px)`;
}

function normalizedH(innerW: number, w: number | null, h: number | null): number {
  if (!w || !h) return Math.round(innerW * (4 / 3));
  return Math.round(innerW * Math.max(0.65, Math.min(1.5, Math.sqrt(h / w))));
}

function AlbumStack({ album, onOpen, cardW }: { album: Album; onOpen: (i: number) => void; cardW: number }) {
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [supportsHover, setSupportsHover] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const cards = album.photos.slice(0, STACK_MAX);
  const n = cards.length;
  const innerW = cardW - 16;
  const maxInnerH = Math.max(...cards.map((p) => normalizedH(innerW, p.width, p.height)));
  const isOpen = hovered || expanded;

  useEffect(() => {
    setSupportsHover(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [expanded]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        ref={containerRef}
        className={`relative ${expanded ? "z-50" : "z-0"}`}
        style={{ width: cardW, height: 8 + maxInnerH + 12 }}
        onMouseEnter={() => { if (supportsHover) setHovered(true); }}
        onMouseLeave={() => setHovered(false)}
      >
        {cards.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => {
              if (supportsHover || expanded) {
                onOpen(i);
                setExpanded(false);
              }
            }}
            onMouseEnter={() => { if (photo.imageUrl && supportsHover) { const img = new window.Image(); img.src = photo.imageUrl; } }}
            className="absolute inset-x-0 top-0 mx-auto rounded-xl bg-white shadow-md"
            style={{ width: cardW, zIndex: i, transformOrigin: "50% 95%", transform: getStackTransform(i, n, isOpen), transition: "transform 0.35s cubic-bezier(0.34,1.4,0.64,1)" }}
          >
            <div className="p-2 pb-3">
              <div className="relative overflow-hidden rounded-sm bg-[#e8e4df]" style={{ width: innerW, height: normalizedH(innerW, photo.width, photo.height) }}>
                {photo.imageUrl
                  ? <Image src={photo.imageUrl} alt={photo.title ?? "photo"} fill sizes="(min-width:768px) 240px,180px" className="object-cover" />
                  : <div className="flex h-full items-center justify-center"><ImageOff className="h-5 w-5 text-[#aaa]" /></div>
                }
              </div>
            </div>
          </button>
        ))}
        {!expanded && !supportsHover && (
          <div
            className="absolute inset-0 z-[100] cursor-pointer"
            onClick={() => setExpanded(true)}
          />
        )}
      </div>
      <div className="relative z-10 text-center">
        <p className="max-w-[150px] truncate text-xs font-medium text-[#ece8e1]">{album.cameraModel}</p>
        <p className="text-[10px] text-[#7a756d]">{album.photos.length} 枚</p>
      </div>
    </div>
  );
}

// ── Masonry View ─────────────────────────────────────────────
function MasonryView({ photos, base, onOpen }: {
  photos: ProfilePhoto[];
  base: string | undefined;
  onOpen: (i: number) => void;
}) {
  return (
    <div className="columns-2 gap-3 px-4 py-6 sm:columns-3 sm:px-6 lg:columns-4 xl:columns-5">
      {photos.map((p, i) => {
        const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
        const aspect = p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4";
        return (
          <div key={p.id} className="break-inside-avoid mb-3">
            <button
              type="button"
              onClick={() => onOpen(i)}
              className="w-full rounded-xl bg-white p-2 pb-3 shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
            >
              <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: aspect }}>
                {url ? (
                  <Image src={url} alt={p.title ?? "photo"} fill sizes="(min-width:1280px) 20vw, (min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw" className="object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
                )}
              </div>
              <div className="mt-2 px-1">
                <PolaroidCaption model={p.camera_model} specs={buildSpecs(p)} />
              </div>
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ── Picked Grid ───────────────────────────────────────────────
function PickedGrid({ photos }: { photos: PickedPhoto[] }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const lbPhotos: LightboxPhoto[] = useMemo(() => photos.map((p) => ({
    id: p.id,
    imageUrl: p.imageUrl,
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    width: p.width,
    height: p.height,
  })), [photos]);

  const prev = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const next = useCallback(() => setLightboxIndex((i) => (i != null && i < lbPhotos.length - 1 ? i + 1 : i)), [lbPhotos.length]);
  const close = useCallback(() => setLightboxIndex(null), []);

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <Heart className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
        <p className="text-sm text-[#7a756d]">Pickした写真がありません</p>
      </div>
    );
  }

  return (
    <>
      {lightboxIndex != null && (
        <PhotoLightbox photos={lbPhotos} index={lightboxIndex} onClose={close} onPrev={prev} onNext={next} />
      )}
      <div className="columns-2 gap-3 px-4 py-6 sm:columns-3 sm:px-6 lg:columns-4 xl:columns-5">
        {photos.map((p, i) => {
          const aspect = p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4";
          return (
            <div key={p.id} className="break-inside-avoid mb-3">
              <button
                type="button"
                onClick={() => setLightboxIndex(i)}
                className="w-full rounded-xl bg-white p-2 pb-3 shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
              >
                <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: aspect }}>
                  {p.imageUrl ? (
                    <Image src={p.imageUrl} alt={p.title ?? "photo"} fill sizes="(min-width:1280px) 20vw, (min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw" className="object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
                  )}
                </div>
                <div className="mt-2 px-1">
                  <PolaroidCaption model={p.camera_model} specs={buildSpecs(p)} />
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Photo Section ────────────────────────────────────────────
function PhotoSection({ photos, pickedPhotos, posterId, posterName, posterAvatarUrl }: {
  photos: ProfilePhoto[];
  pickedPhotos: PickedPhoto[];
  posterId: string;
  posterName: string | null;
  posterAvatarUrl: string | null;
}) {
  const [view, setView] = useState<"album" | "grid" | "pick">("grid");
  const [lbAlbum, setLbAlbum] = useState<LightboxPhoto[]>([]);
  const [lbIndex, setLbIndex] = useState<number | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const cardW = useCardWidth();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const lbPhotos: LightboxPhoto[] = useMemo(() => photos.map((p) => ({
    id: p.id,
    imageUrl: p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    width: p.width,
    height: p.height,
    posterId,
    posterName,
    posterAvatarUrl,
  })), [photos, base, posterId, posterName, posterAvatarUrl]);

  const albums: Album[] = useMemo(() => {
    const map = new Map<string, AlbumPhoto[]>();
    for (const p of photos) {
      const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
      const key = p.camera_model ?? "その他";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ id: p.id, imageUrl: url, title: p.title, camera_model: p.camera_model, width: p.width, height: p.height });
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([cameraModel, ps]) => ({ cameraModel, photos: ps }));
  }, [photos, base]);

  function openAlbum(album: Album, i: number) {
    setLbAlbum(album.photos.map((p) => ({ id: p.id, imageUrl: p.imageUrl, title: p.title, camera_model: p.camera_model, specs: "", width: p.width, height: p.height })));
    setLbIndex(i);
  }

  const prev  = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const next  = useCallback(() => setLightboxIndex((i) => (i != null && i < lbPhotos.length - 1 ? i + 1 : i)), [lbPhotos.length]);
  const close = useCallback(() => setLightboxIndex(null), []);
  const lbPrev  = useCallback(() => setLbIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const lbNext  = useCallback(() => setLbIndex((i) => (i != null && i < lbAlbum.length - 1 ? i + 1 : i)), [lbAlbum.length]);
  const lbClose = useCallback(() => setLbIndex(null), []);

  return (
    <>
      {lightboxIndex != null && (
        <PhotoLightbox photos={lbPhotos} index={lightboxIndex} onClose={close} onPrev={prev} onNext={next} />
      )}
      {lbIndex != null && (
        <PhotoLightbox photos={lbAlbum} index={lbIndex} onClose={lbClose} onPrev={lbPrev} onNext={lbNext} />
      )}

      {/* トグル */}
      <div className="flex justify-center border-b border-white/10 py-3">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#121214] p-1 gap-1">
          <button
            type="button"
            onClick={() => setView("grid")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === "grid" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            一覧
          </button>
          <button
            type="button"
            onClick={() => setView("album")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === "album" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
          >
            <LibraryBig className="h-3.5 w-3.5" />
            アルバム
          </button>
          <button
            type="button"
            onClick={() => setView("pick")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === "pick" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
          >
            <Heart className="h-3.5 w-3.5" />
            Pick
          </button>
        </div>
      </div>

      {view === "pick" ? (
        <PickedGrid photos={pickedPhotos} />
      ) : view === "album" ? (
        photos.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
            <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-x-18 gap-y-28 px-6 pt-28 pb-16 sm:gap-x-30 sm:px-10">
            {albums.map((album) => (
              <AlbumStack key={album.cameraModel} album={album} cardW={cardW} onOpen={(i) => openAlbum(album, i)} />
            ))}
          </div>
        )
      ) : photos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
          <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
        </div>
      ) : (
        <MasonryView photos={photos} base={base} onOpen={(i) => setLightboxIndex(i)} />
      )}
    </>
  );
}

// ── Follow Button ─────────────────────────────────────────────
function FollowButton({
  followeeId,
  initialIsFollowing,
  count,
  onCountChange,
}: {
  followeeId: string;
  initialIsFollowing: boolean;
  count: number;
  onCountChange: (count: number) => void;
}) {
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    const result = await toggleFollow(followeeId);
    if (!result.error) {
      setIsFollowing(result.following);
      onCountChange(result.count);
    }
    setPending(false);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className={`inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-all duration-200 disabled:opacity-60 ${
        isFollowing
          ? "border border-white/15 bg-white/5 text-[#ece8e1] hover:border-red-400/30 hover:bg-red-400/10 hover:text-red-300"
          : "border border-[rgba(212,177,106,0.4)] bg-[rgba(212,177,106,0.1)] text-[#d4b16a] hover:bg-[rgba(212,177,106,0.2)]"
      }`}
    >
      {isFollowing ? (
        <>
          <UserMinus className="h-4 w-4" />
          フォロー中 · {count}
        </>
      ) : (
        <>
          <UserPlus className="h-4 w-4" />
          フォロー · {count}
        </>
      )}
    </button>
  );
}

// ── Main ─────────────────────────────────────────────────────
type Props = {
  profile: PublicProfile;
  photos: ProfilePhoto[];
  pickedPhotos: PickedPhoto[];
  initialIsFollowing: boolean;
  initialFollowerCount: number;
  initialFollowingCount: number;
  myProfileId: string | null;
};

export function PublicProfileClient({
  profile,
  photos,
  pickedPhotos,
  initialIsFollowing,
  initialFollowerCount,
  initialFollowingCount,
  myProfileId,
}: Props) {
  const [followerCount, setFollowerCount] = useState(initialFollowerCount);
  const isOwnProfile = myProfileId === profile.id;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="border-b-2 border-white/10 px-4 py-8 sm:px-8">
        <div className="flex flex-col items-center gap-5">
          <ProfileHeader
            profileId={profile.id}
            avatarUrl={profile.avatar_url}
            displayName={profile.display_name}
            username={profile.username}
            bio={profile.bio}
            photoCount={profile.photo_count}
            followerCount={followerCount}
            followingCount={initialFollowingCount}
          />
          {!isOwnProfile && myProfileId !== null && (
            <FollowButton
              followeeId={profile.id}
              initialIsFollowing={initialIsFollowing}
              count={followerCount}
              onCountChange={setFollowerCount}
            />
          )}
          {!isOwnProfile && myProfileId === null && (
            <p className="text-xs text-[#7a756d]">
              フォローするには<a href="/sign-in" className="ml-1 text-[#d4b16a] hover:underline">ログイン</a>が必要です
            </p>
          )}
        </div>
      </div>

      <PhotoSection
        photos={photos}
        pickedPhotos={pickedPhotos}
        posterId={profile.id}
        posterName={profile.display_name ?? profile.username}
        posterAvatarUrl={profile.avatar_url}
      />
    </div>
  );
}
