"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ImageOff, LayoutGrid, LibraryBig } from "lucide-react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";
import { useMasonryLayout, MASONRY_ROW_PX } from "@/lib/use-masonry";

export type Photo = {
  id: string;
  title: string | null;
  imageUrl: string | null;
  gps_lat: number | null;
  gps_lng: number | null;
  camera_make: string | null;
  camera_model: string | null;
  f_number: number | null;
  shutter_speed: string | null;
  iso: number | null;
  focal_length_mm: number | null;
  width: number | null;
  height: number | null;
};

type Album = { cameraModel: string; photos: Photo[] };

const STACK_MAX = 5;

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

const DEFAULT_ROTATIONS = [-5, -2, 1, 3.5, -3];

function getStackTransform(i: number, n: number, hovered: boolean): string {
  if (!hovered || n === 1) {
    const rot = DEFAULT_ROTATIONS[i % DEFAULT_ROTATIONS.length];
    return `rotate(${rot}deg) translateY(${i * -3}px)`;
  }
  const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
  const angle = t * 24;
  const tx = t * 36;
  const ty = Math.abs(t) * -12;
  return `rotate(${angle}deg) translateX(${tx}px) translateY(${ty}px)`;
}

function normalizedH(innerW: number, w: number | null, h: number | null): number {
  if (!w || !h) return Math.round(innerW * (4 / 3));
  return Math.round(innerW * Math.max(0.65, Math.min(1.5, Math.sqrt(h / w))));
}

function AlbumStack({ album, onOpen, cardW }: { album: Album; onOpen: (index: number) => void; cardW: number }) {
  const [hovered, setHovered] = useState(false);
  const cards = album.photos.slice(0, STACK_MAX);
  const n = cards.length;

  const topPhoto = cards[n - 1];
  const innerW = cardW - 16;
  const innerH = normalizedH(innerW, topPhoto.width, topPhoto.height);
  const cardH = 8 + innerH + 12;

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="relative"
        style={{ width: cardW, height: cardH }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {cards.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => onOpen(i)}
            onMouseEnter={() => {
              if (photo.imageUrl) {
                const img = new window.Image();
                img.src = photo.imageUrl;
              }
            }}
            className="absolute inset-x-0 top-0 mx-auto rounded-xl bg-white shadow-md"
            style={{
              width: cardW,
              zIndex: i,
              transformOrigin: "50% 95%",
              transform: getStackTransform(i, n, hovered),
              transition: "transform 0.35s cubic-bezier(0.34, 1.4, 0.64, 1)",
            }}
          >
            <div className="p-2 pb-3">
              <div
                className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]"
                style={{ width: innerW, height: normalizedH(innerW, photo.width, photo.height) }}
              >
                {photo.imageUrl ? (
                  <Image
                    src={photo.imageUrl}
                    alt={photo.title ?? "photo"}
                    fill
                    sizes="(min-width: 768px) 240px, 180px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <ImageOff className="h-5 w-5 text-[#aaa]" />
                  </div>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="text-center">
        <p className="max-w-[150px] truncate text-xs font-medium text-[#ece8e1]">
          {album.cameraModel}
        </p>
        <p className="text-[10px] text-[#7a756d]">{album.photos.length} 枚</p>
      </div>
    </div>
  );
}

export function HomePageClient({ photos }: { photos: Photo[] }) {
  const cardW = useCardWidth();
  const [view, setView] = useState<"album" | "grid">("album");
  const gridRef = useRef<HTMLDivElement>(null);
  useMasonryLayout(gridRef, [photos, view]);
  const [lightboxPhotos, setLightboxPhotos] = useState<LightboxPhoto[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const albums: Album[] = useMemo(() => {
    const map = new Map<string, Photo[]>();
    for (const photo of photos) {
      const key = photo.camera_model ?? "その他";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(photo);
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([cameraModel, albumPhotos]) => ({ cameraModel, photos: albumPhotos }));
  }, [photos]);

  const allLbPhotos: LightboxPhoto[] = useMemo(() => photos.map((p) => ({
    id: p.id,
    imageUrl: p.imageUrl,
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    width: p.width,
    height: p.height,
  })), [photos]);

  function openAlbum(album: Album, index: number) {
    setLightboxPhotos(
      album.photos.map((p) => ({
        id: p.id,
        imageUrl: p.imageUrl,
        title: p.title,
        camera_model: p.camera_model,
        specs: buildSpecs(p),
        width: p.width,
        height: p.height,
      })),
    );
    setLightboxIndex(index);
  }

  function openGrid(index: number) {
    setLightboxPhotos(allLbPhotos);
    setLightboxIndex(index);
  }

  const lbPrev = useCallback(
    () => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)),
    [],
  );
  const lbNext = useCallback(
    () => setLightboxIndex((i) => (i != null && i < lightboxPhotos.length - 1 ? i + 1 : i)),
    [lightboxPhotos.length],
  );
  const lbClose = useCallback(() => setLightboxIndex(null), []);

  return (
    <div style={{ minHeight: "calc(100dvh - 4rem)" }}>
      {lightboxIndex != null && (
        <PhotoLightbox
          photos={lightboxPhotos}
          index={lightboxIndex}
          onClose={lbClose}
          onPrev={lbPrev}
          onNext={lbNext}
        />
      )}

      {/* ビュー切替トグル */}
      {photos.length > 0 && (
        <div className="flex justify-center pt-10 pb-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#121214] p-1 gap-1">
            <button
              type="button"
              onClick={() => setView("album")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                view === "album"
                  ? "bg-white/10 text-[#ece8e1]"
                  : "text-[#7a756d] hover:text-[#ece8e1]"
              }`}
            >
              <LibraryBig className="h-3.5 w-3.5" />
              アルバム
            </button>
            <button
              type="button"
              onClick={() => setView("grid")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                view === "grid"
                  ? "bg-white/10 text-[#ece8e1]"
                  : "text-[#7a756d] hover:text-[#ece8e1]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              一覧
            </button>
          </div>
        </div>
      )}

      <div className="px-6 pb-16 sm:px-10">
        {photos.length === 0 ? (
          <div className="mt-20 rounded-2xl border-2 border-white/10 p-10 text-center text-sm text-[#7a756d]">
            写真がまだありません。アップロードしてください。
          </div>
        ) : view === "album" ? (
          <div className="flex flex-wrap justify-center gap-x-18 gap-y-28 pt-28 sm:gap-x-30">
            {albums.map((album) => (
              <AlbumStack
                key={album.cameraModel}
                album={album}
                cardW={cardW}
                onOpen={(i) => openAlbum(album, i)}
              />
            ))}
          </div>
        ) : (
          <div
            ref={gridRef}
            className="grid grid-cols-2 pt-6 sm:grid-cols-4 lg:grid-cols-6"
            style={{ gridAutoRows: `${MASONRY_ROW_PX}px`, columnGap: 12, rowGap: 0 }}
          >
            {photos.map((p, i) => {
              const isWide = p.width && p.height && p.width > p.height;
              return (
                <div key={p.id} className={isWide ? "col-span-2" : ""}>
                  <button
                    type="button"
                    onClick={() => openGrid(i)}
                    onMouseEnter={() => {
                      if (p.imageUrl) {
                        const img = new window.Image();
                        img.src = p.imageUrl;
                      }
                    }}
                    className="mb-3 w-full rounded-xl bg-white p-2 pb-3 shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
                  >
                    <div
                      className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]"
                      style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4" }}
                    >
                      {p.imageUrl ? (
                        <Image
                          src={p.imageUrl}
                          alt={p.title ?? "photo"}
                          fill
                          sizes="(min-width: 640px) 40vw, 50vw"
                          className="object-cover"
                        />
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
        )}
      </div>
    </div>
  );
}
