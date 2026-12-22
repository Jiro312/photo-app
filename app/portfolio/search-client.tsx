"use client";

import { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Camera, Search, SlidersHorizontal, Users, X } from "lucide-react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { buildSpecs } from "@/components/polaroid-caption";

export type SearchUser = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  photoCount: number;
};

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

function filterDisplay(key: keyof Filters, val: string): string {
  if (!val) return "";
  switch (key) {
    case "fNumber": return fLabel(Number(val));
    case "iso":     return isoLabel(Number(val));
    case "focal":   return focalLabel(Number(val));
    default:        return val;
  }
}

function photoAspect(width: number | null, height: number | null): string {
  if (width && height) return `${width} / ${height}`;
  return "3 / 4";
}

const selectCls =
  "h-9 w-full rounded-lg border border-white/[0.08] bg-[#111113] px-3 text-xs text-[#ece8e1] outline-none transition focus:border-white/20 cursor-pointer";

export function SearchClient({ photos, users }: { photos: SearchPhoto[]; users: SearchUser[] }) {
  const [mainTab, setMainTab] = useState<"photos" | "users">("photos");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [userQuery, setUserQuery] = useState("");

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
  const activeFilterCount = Object.entries(filters).filter(([k, v]) => k !== "query" && Boolean(v)).length;

  const filteredUsers = useMemo(() => {
    const q = userQuery.toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      u.display_name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q)
    );
  }, [users, userQuery]);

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
    <div className="w-full" style={{ minHeight: "calc(100dvh - 4rem)" }}>
      <style>{`
        @keyframes photoIn {
          from { opacity: 0; transform: scale(0.94); }
          to   { opacity: 1; transform: scale(1); }
        }
        .photo-in { animation: photoIn 0.35s ease both; }
      `}</style>

      {lightboxIndex != null && (
        <PhotoLightbox photos={lbPhotos} index={lightboxIndex} onClose={lbClose} onPrev={lbPrev} onNext={lbNext} />
      )}

      {/* ── 検索バー（sticky） ── */}
      <div className="sticky z-40 bg-[#0a0a0b]/92 backdrop-blur-md" style={{ top: "var(--sticky-top)" }}>
        <div className="px-4 pt-4 pb-3 sm:px-5">

          {/* タブ + 件数 */}
          <div className="mb-3 flex items-center justify-between">
            <div className="flex gap-0.5 rounded-xl border border-white/[0.08] bg-[#111113] p-1">
              <button
                type="button"
                onClick={() => setMainTab("photos")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${mainTab === "photos" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
              >
                <Camera className="h-3.5 w-3.5" />
                写真
              </button>
              <button
                type="button"
                onClick={() => setMainTab("users")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${mainTab === "users" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
              >
                <Users className="h-3.5 w-3.5" />
                ユーザー
              </button>
            </div>
            {mainTab === "photos" && (
              <span className="text-xs text-[#3d3a36]">
                {results.length !== photos.length ? `${results.length} / ${photos.length} 枚` : `${photos.length} 枚`}
              </span>
            )}
          </div>

          {/* 検索バー */}
          {mainTab === "photos" ? (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3d3a36]" />
                <input
                  type="search"
                  value={filters.query}
                  onChange={set("query")}
                  placeholder="タイトル・メーカー・機種名で検索"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#111113] pl-10 pr-4 text-sm text-[#ece8e1] placeholder-[#3d3a36] outline-none transition focus:border-white/20 focus:bg-[#161618]"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                  showFilters || activeFilterCount > 0
                    ? "border-white/20 bg-white/[0.07] text-[#ece8e1]"
                    : "border-white/[0.08] bg-[#111113] text-[#5c5852] hover:border-white/15 hover:text-[#ece8e1]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#d4b16a] text-[9px] font-bold text-[#0a0a0b]">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3d3a36]" />
              <input
                type="search"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="ユーザー名・表示名で検索"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#111113] pl-10 pr-4 text-sm text-[#ece8e1] placeholder-[#3d3a36] outline-none transition focus:border-white/20 focus:bg-[#161618]"
              />
            </div>
          )}

          {/* アクティブフィルターチップ */}
          {activeFilterCount > 0 && mainTab === "photos" && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {(Object.entries(filters) as [keyof Filters, string][])
                .filter(([k, v]) => k !== "query" && v)
                .map(([key, val]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, [key]: "" }))}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#ece8e1] transition hover:bg-white/10"
                  >
                    {filterDisplay(key, val)}
                    <X className="h-2.5 w-2.5 shrink-0 text-[#7a756d]" />
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, make: "", model: "", shutter: "", fNumber: "", iso: "", focal: "" }))}
                className="text-[11px] text-[#5c5852] transition hover:text-[#ece8e1]"
              >
                すべて解除
              </button>
            </div>
          )}
        </div>

        {/* フィルターパネル */}
        {mainTab === "photos" && showFilters && (
          <div className="border-t border-white/[0.06] px-4 py-4 sm:px-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {([
                { label: "メーカー",   key: "make"    as const, opts: makes,    fmt: String },
                { label: "機種",       key: "model"   as const, opts: models,   fmt: String },
                { label: "シャッター", key: "shutter" as const, opts: shutters, fmt: String },
                { label: "絞り値",     key: "fNumber" as const, opts: fNumbers, fmt: (v: unknown) => fLabel(v as number) },
                { label: "ISO",        key: "iso"     as const, opts: isos,     fmt: (v: unknown) => isoLabel(v as number) },
                { label: "焦点距離",   key: "focal"   as const, opts: focals,   fmt: (v: unknown) => focalLabel(v as number) },
              ]).map(({ label, key, opts, fmt }) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-medium uppercase tracking-widest text-[#3d3a36]">{label}</label>
                  <select value={filters[key]} onChange={set(key)} className={selectCls}>
                    <option value="">すべて</option>
                    {(opts as unknown[]).map((v) => (
                      <option key={String(v)} value={String(v)}>{fmt(v)}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="border-b border-white/[0.06]" />
      </div>

      {/* ── コンテンツ ── */}
      {mainTab === "users" ? (
        /* ユーザー一覧 */
        <div className="px-4 py-4 sm:px-6">
          {filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
              <Users className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
              <p className="text-sm text-[#7a756d]">ユーザーが見つかりません</p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/5">
              {filteredUsers.map((u) => {
                const name = u.display_name ?? u.username ?? "ユーザー";
                return (
                  <Link
                    key={u.id}
                    href={`/u/${u.id}`}
                    className="flex items-center gap-3 py-3 transition hover:bg-white/5 rounded-xl px-2 -mx-2"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#1d1d22]">
                      {u.avatar_url ? (
                        <Image src={u.avatar_url} alt={name} fill className="object-cover" sizes="44px" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-sm font-medium text-[#7a756d]">
                          {name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#ece8e1]">{name}</p>
                      {u.username && (
                        <p className="truncate text-xs text-[#7a756d]">@{u.username}</p>
                      )}
                    </div>
                    <p className="shrink-0 text-xs text-[#7a756d]">{u.photoCount}枚</p>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* 写真マソンリー */
        <div className="px-3 py-4 sm:px-4">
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
            <div className="columns-2 gap-2.5 sm:columns-3 lg:columns-4 xl:columns-5">
              {results.map((p, i) => (
                <div
                  key={p.id}
                  className="photo-in break-inside-avoid mb-2.5"
                  style={{ animationDelay: `${Math.min(i * 20, 400)}ms` }}
                >
                  <div className="group overflow-hidden rounded-2xl bg-[#111113] transition-shadow duration-300 hover:shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
                    {/* 画像 */}
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(i)}
                      onMouseEnter={() => {
                        if (p.imageUrl) { const img = new window.Image(); img.src = p.imageUrl; }
                      }}
                      className="relative block w-full overflow-hidden"
                      style={{ aspectRatio: photoAspect(p.width, p.height) }}
                    >
                      {p.imageUrl ? (
                        <Image
                          src={p.imageUrl}
                          alt={p.title ?? "photo"}
                          fill
                          sizes="(min-width:1280px) 20vw, (min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw"
                          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#1a1a1b] text-[#555]">—</div>
                      )}
                    </button>

                    {/* カード情報 */}
                    <div className="px-3 py-2.5">
                      {p.title && (
                        <p className="mb-1 truncate text-[13px] font-medium text-[#ece8e1]">{p.title}</p>
                      )}
                      {p.camera_model && (
                        <p className="truncate text-[11px] text-[#7a756d]">
                          Shot on <span className="font-medium text-[#a09b94]">{p.camera_model}</span>
                        </p>
                      )}
                      {buildSpecs(p) && (
                        <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#4a4642]">
                          {buildSpecs(p)}
                        </p>
                      )}
                      {p.posterName && (
                        <Link
                          href={`/u/${p.posterId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 flex items-center gap-1.5 transition-opacity hover:opacity-70"
                        >
                          <div className="relative h-5 w-5 shrink-0 overflow-hidden rounded-full bg-[#1d1d22]">
                            {p.posterAvatarUrl ? (
                              <Image src={p.posterAvatarUrl} alt="" fill className="object-cover" sizes="20px" />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-[9px] font-medium text-[#7a756d]">
                                {p.posterName[0].toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span className="truncate text-[11px] text-[#5c5852]">{p.posterName}</span>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
