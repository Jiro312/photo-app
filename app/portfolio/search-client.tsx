"use client";

import { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import { Search, X, SlidersHorizontal } from "lucide-react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";

export type SearchPhoto = {
  id: string;
  title: string | null;
  imageUrl: string | null;
  camera_make: string | null;
  camera_model: string | null;
  f_number: number | null;
  shutter_speed: string | null;
  iso: number | null;
  focal_length_mm: number | null;
  width: number | null;
  height: number | null;
  posterName: string | null;
  posterAvatarUrl: string | null;
  posterId: string | null;
};


type Filters = {
  query: string;
  make: string;
  model: string;
  shutter: string;
  fNumber: string;
  iso: string;
  focal: string;
};

const EMPTY: Filters = { query: "", make: "", model: "", shutter: "", fNumber: "", iso: "", focal: "" };

function unique<T>(arr: (T | null | undefined)[]): T[] {
  return [...new Set(arr.filter((v): v is T => v != null && v !== ""))]
    .sort((a, b) => String(a).localeCompare(String(b), "ja"));
}

function fLabel(n: number) { return `f/${n >= 10 ? n.toFixed(0) : String(n)}`; }
function isoLabel(n: number) { return `ISO ${n}`; }
function focalLabel(n: number) { return `${n}mm`; }

function photoAspect(width: number | null, height: number | null): string {
  if (width && height) return `${width} / ${height}`;
  return "3 / 4";
}

const selectCls =
  "h-9 rounded-lg border border-white/10 bg-[#121214] px-3 text-xs text-[#ece8e1] outline-none transition focus:border-white/30 cursor-pointer";

export function SearchClient({ photos }: { photos: SearchPhoto[] }) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    setFilters((f) => ({ ...f, [k]: e.target.value }));

  const makes    = useMemo(() => unique(photos.map((p) => p.camera_make)), [photos]);
  const models   = useMemo(() => {
    const src = filters.make ? photos.filter((p) => p.camera_make === filters.make) : photos;
    return unique(src.map((p) => p.camera_model));
  }, [photos, filters.make]);
  const shutters = useMemo(() => unique(photos.map((p) => p.shutter_speed)), [photos]);
  const fNumbers = useMemo(() => unique(photos.map((p) => p.f_number)), [photos]);
  const isos     = useMemo(() => unique(photos.map((p) => p.iso)), [photos]);
  const focals   = useMemo(() => unique(photos.map((p) => p.focal_length_mm)), [photos]);

  const results = useMemo(() => {
    const q = filters.query.toLowerCase();
    return photos.filter((p) => {
      if (q && ![p.title, p.camera_make, p.camera_model].some((s) => s?.toLowerCase().includes(q))) return false;
      if (filters.make    && p.camera_make     !== filters.make)             return false;
      if (filters.model   && p.camera_model    !== filters.model)            return false;
      if (filters.shutter && p.shutter_speed   !== filters.shutter)          return false;
      if (filters.fNumber && p.f_number        !== Number(filters.fNumber))  return false;
      if (filters.iso     && p.iso             !== Number(filters.iso))      return false;
      if (filters.focal   && p.focal_length_mm !== Number(filters.focal))    return false;
      return true;
    });
  }, [photos, filters]);

  const isFiltered = Object.values(filters).some(Boolean);

  const lbPhotos: LightboxPhoto[] = useMemo(() => results.map((p) => ({
    id: p.id,
    imageUrl: p.imageUrl,
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    width: p.width,
    height: p.height,
    posterName: p.posterName || "No Name",
    posterAvatarUrl: p.posterAvatarUrl,
    posterId: p.posterId,
  })), [results]);

  const lbPrev  = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const lbNext  = useCallback(() => setLightboxIndex((i) => (i != null && i < lbPhotos.length - 1 ? i + 1 : i)), [lbPhotos.length]);
  const lbClose = useCallback(() => setLightboxIndex(null), []);

  return (
    <div style={{ minHeight: "calc(100dvh - 4rem)" }}>
      <style>{`
        @keyframes photoIn {
          from { opacity: 0; transform: scale(0.94); }
          to   { opacity: 1; transform: scale(1); }
        }
        .photo-in {
          animation: photoIn 0.35s ease both;
        }
      `}</style>

      {lightboxIndex != null && (
        <PhotoLightbox photos={lbPhotos} index={lightboxIndex} onClose={lbClose} onPrev={lbPrev} onNext={lbNext} />
      )}

      {/* ── 検索バー（sticky） ── */}
      <div className="sticky top-0 z-40 border-b border-white/5 bg-[#0a0a0b]/85 backdrop-blur-md px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a756d]" />
            <input
              type="search"
              value={filters.query}
              onChange={set("query")}
              placeholder="タイトル・メーカー・機種名で検索..."
              className="h-10 w-full rounded-xl border border-white/10 bg-[#121214] pl-10 pr-4 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none transition focus:border-white/30"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 h-10 text-xs transition ${
              showFilters || isFiltered
                ? "border-white/30 text-[#ece8e1] bg-white/5"
                : "border-white/10 text-[#7a756d] hover:border-white/20 hover:text-[#ece8e1]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            フィルター
            {isFiltered && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px] font-semibold">
                {Object.values(filters).filter(Boolean).length}
              </span>
            )}
          </button>
          <p className="hidden shrink-0 text-xs text-[#7a756d] sm:block">
            {results.length} / {photos.length} 枚
          </p>
        </div>

        {/* フィルターパネル */}
        {showFilters && (
          <div className="mt-3 rounded-xl border border-white/10 bg-[#0d0d0e] p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {([
                { label: "メーカー",   key: "make"    as const, opts: makes,    fmt: String },
                { label: "機種",       key: "model"   as const, opts: models,   fmt: String },
                { label: "シャッター", key: "shutter" as const, opts: shutters, fmt: String },
                { label: "絞り値",     key: "fNumber" as const, opts: fNumbers, fmt: (v: unknown) => fLabel(v as number) },
                { label: "ISO",        key: "iso"     as const, opts: isos,     fmt: (v: unknown) => isoLabel(v as number) },
                { label: "焦点距離",   key: "focal"   as const, opts: focals,   fmt: (v: unknown) => focalLabel(v as number) },
              ]).map(({ label, key, opts, fmt }) => (
                <div key={key} className="flex flex-col gap-1">
                  <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">{label}</label>
                  <select value={filters[key]} onChange={set(key)} className={selectCls}>
                    <option value="">すべて</option>
                    {(opts as unknown[]).map((v) => (
                      <option key={String(v)} value={String(v)}>{fmt(v)}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            {isFiltered && (
              <button
                type="button"
                onClick={() => setFilters(EMPTY)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
              >
                <X className="h-3 w-3" />
                フィルターをリセット
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── マソンリーボード ── */}
      <div className="px-4 py-6 sm:px-6">
        {results.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-24 text-center">
            <Search className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
            <p className="text-sm text-[#7a756d]">条件に一致する写真がありません</p>
            {isFiltered && (
              <button type="button" onClick={() => setFilters(EMPTY)} className="text-xs text-[#ece8e1] underline underline-offset-4">
                フィルターをリセット
              </button>
            )}
          </div>
        ) : (
          <div className="columns-2 gap-3 sm:columns-3 lg:columns-4 xl:columns-5">
            {results.map((p, i) => (
              <div
                key={p.id}
                className="photo-in break-inside-avoid mb-3"
                style={{ animationDelay: `${Math.min(i * 30, 500)}ms` }}
              >
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  onMouseEnter={() => {
                    if (p.imageUrl) {
                      const img = new window.Image();
                      img.src = p.imageUrl;
                    }
                  }}
                  className="w-full rounded-xl bg-white p-2 pb-3 shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
                >
                  <div
                    className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]"
                    style={{ aspectRatio: photoAspect(p.width, p.height) }}
                  >
                    {p.imageUrl ? (
                      <Image
                        src={p.imageUrl}
                        alt={p.title ?? "photo"}
                        fill
                        sizes="(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
