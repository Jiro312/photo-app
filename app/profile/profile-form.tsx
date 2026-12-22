"use client";

import Image from "next/image";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { BarChart3, Camera, ChevronDown, Eye, EyeOff, ImageOff, LayoutGrid, LibraryBig, Loader2, LogOut, Pencil, Save, X, Grid3X3, Check, Plus, Minus, Star, Heart, Trash2 } from "lucide-react";
import { SignOutButton } from "@clerk/nextjs";
import { upsertProfile, uploadAvatar, deletePhoto, deletePhotos, updatePhotoMeta, togglePhotoVisibility, updateFeaturedPhoto, type ProfileRow, type ProfilePhoto } from "@/app/actions/profile";
import type { PickedPhoto } from "@/app/actions/pick";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";
import { ProfileHeader } from "@/components/profile-header";
import { AnalyticsClient } from "@/components/analytics-client";

// ── Avatar Crop Modal ─────────────────────────────────────────
type CropModalProps = {
  file: File;
  onConfirm: (blob: Blob) => void;
  onCancel: () => void;
};

const CIRCLE_SIZE = 260;
const OUTPUT_SIZE = 512;
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.05;

function AvatarCropModal({ file, onConfirm, onCancel }: CropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    async function load() {
      const isHeic = ["image/heic", "image/heif"].includes(file.type)
        || /\.(heic|heif)$/i.test(file.name);
      let blob: Blob = file;
      if (isHeic) {
        const heic2any = (await import("heic2any")).default;
        const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.8 });
        blob = Array.isArray(converted) ? converted[0] : converted;
      }
      objectUrl = URL.createObjectURL(blob);
      const img = new window.Image();
      img.onload = () => { setImgEl(img); };
      img.src = objectUrl;
    }
    void load();
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [file]);

  // ズーム変更時に最大オフセットを再計算
  const { maxOx, maxOy } = useMemo(() => {
    if (!imgEl) return { maxOx: 0, maxOy: 0 };
    const bs = Math.max(CIRCLE_SIZE / imgEl.naturalWidth, CIRCLE_SIZE / imgEl.naturalHeight);
    const sw = imgEl.naturalWidth * bs * zoom;
    const sh = imgEl.naturalHeight * bs * zoom;
    return {
      maxOx: Math.max(0, (sw - CIRCLE_SIZE) / 2),
      maxOy: Math.max(0, (sh - CIRCLE_SIZE) / 2),
    };
  }, [imgEl, zoom]);

  const clamp = useCallback((ox: number, oy: number) => ({
    x: Math.max(-maxOx, Math.min(maxOx, ox)),
    y: Math.max(-maxOy, Math.min(maxOy, oy)),
  }), [maxOx, maxOy]);

  // ズーム変更時にオフセットを範囲内に再クランプ
  useEffect(() => {
    setOffset((o) => clamp(o.x, o.y));
  }, [clamp]);

  // プレビュー描画
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const bs = Math.max(CIRCLE_SIZE / imgEl.naturalWidth, CIRCLE_SIZE / imgEl.naturalHeight);
    const sw = imgEl.naturalWidth * bs * zoom;
    const sh = imgEl.naturalHeight * bs * zoom;
    const ox = Math.max(-maxOx, Math.min(maxOx, offset.x));
    const oy = Math.max(-maxOy, Math.min(maxOy, offset.y));
    ctx.clearRect(0, 0, CIRCLE_SIZE, CIRCLE_SIZE);
    ctx.drawImage(imgEl, (CIRCLE_SIZE - sw) / 2 + ox, (CIRCLE_SIZE - sh) / 2 + oy, sw, sh);
  }, [imgEl, offset, zoom, maxOx, maxOy]);

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStart.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || !dragStart.current) return;
    setOffset(clamp(dragStart.current.ox + e.clientX - dragStart.current.px,
                     dragStart.current.oy + e.clientY - dragStart.current.py));
  };
  const onPointerUp = () => { setDragging(false); dragStart.current = null; };

  // 確定: 元画像から OUTPUT_SIZE×OUTPUT_SIZE でクロップ（高品質）
  const handleConfirm = () => {
    if (!imgEl) return;
    const bs = Math.max(CIRCLE_SIZE / imgEl.naturalWidth, CIRCLE_SIZE / imgEl.naturalHeight);
    const effectiveScale = bs * zoom;
    const ox = Math.max(-maxOx, Math.min(maxOx, offset.x));
    const oy = Math.max(-maxOy, Math.min(maxOy, offset.y));
    // 元画像座標でのクロップ領域
    const srcSize = CIRCLE_SIZE / effectiveScale;
    const srcX = (imgEl.naturalWidth - srcSize) / 2 - ox / effectiveScale;
    const srcY = (imgEl.naturalHeight - srcSize) / 2 - oy / effectiveScale;
    const out = document.createElement("canvas");
    out.width = OUTPUT_SIZE; out.height = OUTPUT_SIZE;
    out.getContext("2d")!.drawImage(imgEl, srcX, srcY, srcSize, srcSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    // toBlob は非同期だが 512px なので即座に完了し、モーダルが閉じた後にアップロード開始
    out.toBlob((blob) => { if (blob) onConfirm(blob); }, "image/webp", 0.92);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="flex w-full max-w-sm flex-col overflow-hidden rounded-t-3xl border border-white/[0.07] bg-[#0f0f11] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <button
            type="button"
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-[#ece8e1] transition hover:bg-white/[0.13]"
          >
            <X className="h-4 w-4" />
          </button>
          <h2 className="text-sm font-semibold text-[#ece8e1]">アイコンをトリミング</h2>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!imgEl}
            className="inline-flex h-8 items-center rounded-full bg-[#ece8e1] px-5 text-xs font-semibold text-[#0a0a0b] transition hover:bg-white disabled:opacity-40"
          >
            確定
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col items-center gap-5 px-6 py-7">
          <p className="text-[11px] text-[#7a756d]">ドラッグで位置・スライダーでズーム調整</p>

          {/* Circle preview */}
          <div
            className="relative overflow-hidden rounded-full bg-[#0a0a0c]"
            style={{ width: CIRCLE_SIZE, height: CIRCLE_SIZE, cursor: dragging ? "grabbing" : "grab" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            <canvas
              ref={canvasRef}
              width={CIRCLE_SIZE}
              height={CIRCLE_SIZE}
              className="block select-none"
              style={{ userSelect: "none", pointerEvents: "none" }}
            />
            {!imgEl && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#7a756d]" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/20" />
          </div>

          {/* Zoom controls */}
          <div className="flex w-full items-center gap-3">
            <button
              type="button"
              aria-label="ズームアウト"
              onClick={() => setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - 0.1) * 100) / 100))}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-[#7a756d] transition hover:border-white/30 hover:text-[#ece8e1]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={ZOOM_STEP}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-1 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#ece8e1]"
            />
            <button
              type="button"
              aria-label="ズームイン"
              onClick={() => setZoom((z) => Math.min(ZOOM_MAX, Math.round((z + 0.1) * 100) / 100))}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-[#7a756d] transition hover:border-white/30 hover:text-[#ece8e1]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────

const inputClass =
  "w-full rounded-lg border-2 border-white/10 bg-[#0a0a0b] px-3 py-2.5 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none transition-colors focus:border-white/40";

// ── Avatar ───────────────────────────────────────────────────
function Avatar({ src, initial, size = 96 }: { src?: string | null; initial: string; size?: number }) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full border-2 border-white/10 bg-[#121214]"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt="avatar" fill className="object-cover" sizes={`${size}px`} unoptimized />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-2xl font-light text-[#7a756d]">
          {initial}
        </span>
      )}
    </div>
  );
}

// ── Edit Photo Modal ─────────────────────────────────────────
function EditPhotoModal({ photo, onClose, onSave }: {
  photo: ProfilePhoto;
  onClose: () => void;
  onSave: (updated: ProfilePhoto) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);
    const result = await updatePhotoMeta(photo.id, fd);
    setSaving(false);
    if (result.error) { setError(result.error); return; }

    const title = (fd.get("title") as string).trim() || null;
    const camera_model = (fd.get("camera_model") as string).trim() || null;
    const shutter_speed = (fd.get("shutter_speed") as string).trim() || null;
    const fStr = (fd.get("f_number") as string).trim();
    const f_number = fStr ? parseFloat(fStr) || null : null;
    const isoStr = (fd.get("iso") as string).trim();
    const iso = isoStr ? parseInt(isoStr, 10) || null : null;
    const flStr = (fd.get("focal_length_mm") as string).trim();
    const focal_length_mm = flStr ? parseInt(flStr, 10) || null : null;

    onSave({ ...photo, title, camera_model, shutter_speed, f_number, iso, focal_length_mm });
  }

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 p-4">
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-white/10 bg-[#121214] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#ece8e1]">写真を編集</h2>
          <button type="button" onClick={onClose} className="text-[#7a756d] transition hover:text-[#ece8e1]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">タイトル</label>
            <input name="title" type="text" defaultValue={photo.title ?? ""} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">カメラモデル</label>
            <input name="camera_model" type="text" defaultValue={photo.camera_model ?? ""} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">シャッター速度</label>
              <input name="shutter_speed" type="text" defaultValue={photo.shutter_speed ?? ""} placeholder="1/250" className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">F値</label>
              <input name="f_number" type="number" step="0.1" defaultValue={photo.f_number ?? ""} placeholder="1.4" className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">ISO</label>
              <input name="iso" type="number" defaultValue={photo.iso ?? ""} placeholder="400" className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">焦点距離 (mm)</label>
              <input name="focal_length_mm" type="number" defaultValue={photo.focal_length_mm ?? ""} placeholder="50" className={inputClass} />
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex gap-3">
            <button type="submit" disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2.5 text-xs font-medium text-[#ece8e1] transition hover:bg-white/10 disabled:opacity-40">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              保存
            </button>
            <button type="button" onClick={onClose}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2.5 text-xs font-medium text-[#7a756d] transition hover:bg-white/5">
              <X className="h-3.5 w-3.5" />
              キャンセル
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Album helpers ────────────────────────────────────────────
type AlbumPhoto = { id: string; imageUrl: string | null; title: string | null; camera_model: string | null; width: number | null; height: number | null; shutter_speed: string | null; f_number: number | null; iso: number | null; focal_length_mm: number | null };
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
        {/* モバイル：折りたたみ時に全面を覆うオーバーレイ */}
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

// ── Grid View ─────────────────────────────────────────────────
function MasonryView({ photos, base, onOpen, featuredId, onSetFeatured, selectMode, selectedIds, onToggleSelect }: {
  photos: ProfilePhoto[];
  base: string | undefined;
  onOpen: (i: number) => void;
  featuredId?: string | null;
  onSetFeatured?: (id: string | null) => void;
  selectMode?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-0.5 lg:grid-cols-4 xl:grid-cols-5">
      {photos.map((p, i) => {
        const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
        const isSelected = selectedIds?.has(p.id) ?? false;
        return (
          <div key={p.id} className="relative">
            <button
              type="button"
              onClick={() => selectMode ? onToggleSelect?.(p.id) : onOpen(i)}
              className={`group relative block w-full aspect-square overflow-hidden bg-[#1a1a1b] transition-opacity ${selectMode ? "cursor-pointer" : "hover:opacity-85"} ${isSelected ? "ring-2 ring-inset ring-[#d4b16a]" : ""}`}
            >
              {url ? (
                <Image
                  src={url}
                  alt={p.title ?? "photo"}
                  fill
                  sizes="(min-width:1280px) 18vw, (min-width:1024px) 22vw, 33vw"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#555]">—</div>
              )}
              {!p.is_public && (
                <div className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] text-white/80">
                  <EyeOff className="h-2.5 w-2.5" />
                  非公開
                </div>
              )}
            </button>
            {selectMode && (
              <div
                className={`pointer-events-none absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${isSelected ? "border-[#d4b16a] bg-[#d4b16a]" : "border-white/60 bg-black/30"}`}
              >
                {isSelected && <Check className="h-3 w-3 text-[#0a0a0b]" />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

type SortKey = "created_desc" | "created_asc" | "shot_desc" | "shot_asc";

const SORT_LABELS: Record<SortKey, string> = {
  created_desc: "投稿日が新しい順",
  created_asc:  "投稿日が古い順",
  shot_desc:    "撮影日が新しい順",
  shot_asc:     "撮影日が古い順",
};

function sortPhotos(photos: ProfilePhoto[], key: SortKey): ProfilePhoto[] {
  return [...photos].sort((a, b) => {
    if (key === "created_desc") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (key === "created_asc")  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (key === "shot_desc") {
      const ta = a.shot_at ? new Date(a.shot_at).getTime() : 0;
      const tb = b.shot_at ? new Date(b.shot_at).getTime() : 0;
      return tb - ta;
    }
    if (key === "shot_asc") {
      const ta = a.shot_at ? new Date(a.shot_at).getTime() : 0;
      const tb = b.shot_at ? new Date(b.shot_at).getTime() : 0;
      return ta - tb;
    }
    return 0;
  });
}

// ── Photo Grid ───────────────────────────────────────────────
function PhotoGrid({ photos: initialPhotos, featuredId: initialFeaturedId, onFeaturedChange, ownerId }: {
  photos: ProfilePhoto[];
  featuredId?: string | null;
  onFeaturedChange?: (id: string | null) => void;
  ownerId?: string;
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [sortKey, setSortKey] = useState<SortKey>("created_desc");
  const [sortOpen, setSortOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editPhoto, setEditPhoto] = useState<ProfilePhoto | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(initialFeaturedId ?? null);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const sortedPhotos = useMemo(() => sortPhotos(photos, sortKey), [photos, sortKey]);
  const sortedRef = useRef(sortedPhotos);
  sortedRef.current = sortedPhotos;

  const handleSetFeatured = useCallback(async (id: string | null) => {
    setFeaturedId(id);
    onFeaturedChange?.(id);
    await updateFeaturedPhoto(id);
  }, [onFeaturedChange]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
    setConfirmDelete(false);
  }

  async function handleBulkDelete() {
    if (!selectedIds.size) return;
    setDeleting(true);
    const result = await deletePhotos([...selectedIds]);
    if (!result.error) {
      setPhotos((ps) => ps.filter((p) => !selectedIds.has(p.id)));
      exitSelectMode();
    }
    setDeleting(false);
  }

  const prev  = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const next  = useCallback(() => setLightboxIndex((i) => (i != null && i < sortedRef.current.length - 1 ? i + 1 : i)), []);
  const close = useCallback(() => setLightboxIndex(null), []);

  const handleDelete = useCallback(async (id: string) => {
    const result = await deletePhoto(id);
    if (result.error) return;
    setPhotos((ps) => {
      const next = ps.filter((p) => p.id !== id);
      setLightboxIndex((idx) => idx == null ? null : Math.min(idx, next.length - 1));
      return next;
    });
  }, []);

  const handleEdit = useCallback((id: string) => {
    const photo = sortedRef.current.find((p) => p.id === id);
    if (photo) setEditPhoto(photo);
  }, []);

  const handleToggleVisibility = useCallback(async (id: string, isPublic: boolean) => {
    const result = await togglePhotoVisibility(id, isPublic);
    if (result.error) return;
    setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, is_public: isPublic } : p)));
  }, []);

  const lbPhotos: LightboxPhoto[] = sortedPhotos.map((p) => ({
    id: p.id,
    imageUrl: p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    isPublic: p.is_public,
    width: p.width,
    height: p.height,
    posterId: ownerId,
  }));

  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
        <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
      </div>
    );
  }

  return (
    <>
      {editPhoto && (
        <EditPhotoModal
          photo={editPhoto}
          onClose={() => setEditPhoto(null)}
          onSave={(updated) => {
            setPhotos((ps) => ps.map((p) => (p.id === updated.id ? updated : p)));
            setEditPhoto(null);
          }}
        />
      )}

      {lightboxIndex != null && !selectMode && (
        <PhotoLightbox
          photos={lbPhotos}
          index={lightboxIndex}
          onClose={close}
          onPrev={prev}
          onNext={next}
          onDelete={handleDelete}
          onEdit={handleEdit}
          onToggleVisibility={handleToggleVisibility}
        />
      )}

      {/* 確認ダイアログ */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="flex w-full max-w-xs flex-col gap-4 rounded-2xl border border-white/10 bg-[#121214] p-6">
            <p className="text-sm text-[#ece8e1]">
              {selectedIds.size}枚の写真を削除しますか？この操作は元に戻せません。
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={deleting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-500/80 px-4 py-2 text-xs font-medium text-white transition hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                削除する
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-lg border border-white/10 px-4 py-2 text-xs text-[#7a756d] transition hover:bg-white/5"
              >
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ツールバー */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 sm:px-6">
        {selectMode ? (
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#7a756d]">{selectedIds.size}枚選択中</span>
            <button
              type="button"
              onClick={() => selectedIds.size > 0 && setConfirmDelete(true)}
              disabled={selectedIds.size === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/30 disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
              削除
            </button>
            <button
              type="button"
              onClick={exitSelectMode}
              className="text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
            >
              キャンセル
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            {/* ソートドロップダウン */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSortOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
              >
                {SORT_LABELS[sortKey]}
                <ChevronDown className="h-3 w-3" />
              </button>
              {sortOpen && (
                <div className="absolute left-0 top-full z-20 mt-1 min-w-[160px] overflow-hidden rounded-xl border border-white/10 bg-[#121214] shadow-xl">
                  {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setSortKey(key); setSortOpen(false); }}
                      className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs transition hover:bg-white/5 ${sortKey === key ? "text-[#ece8e1]" : "text-[#7a756d]"}`}
                    >
                      {sortKey === key && <Check className="h-3 w-3 shrink-0" />}
                      <span className={sortKey === key ? "" : "pl-5"}>{SORT_LABELS[key]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectMode(true)}
              className="text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
            >
              選択
            </button>
          </div>
        )}
      </div>

      <MasonryView
        photos={sortedPhotos}
        base={base}
        onOpen={(i) => { if (!selectMode) setLightboxIndex(i); }}
        featuredId={featuredId}
        onSetFeatured={selectMode ? undefined : handleSetFeatured}
        selectMode={selectMode}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
      />
    </>
  );
}

// ── Picked Photos Grid ────────────────────────────────────────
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
        {photos.map((p, i) => (
          <div key={p.id} className="break-inside-avoid mb-3">
            <button
              type="button"
              onClick={() => setLightboxIndex(i)}
              className="w-full rounded-xl bg-white p-2 pb-3 shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
            >
              <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4" }}>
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
        ))}
      </div>
    </>
  );
}

// ── Photo Section (album + grid toggle) ─────────────────────
function PhotoSection({ photos: initialPhotos, featuredId, onFeaturedChange, pickedPhotos, ownerId }: {
  photos: ProfilePhoto[];
  featuredId?: string | null;
  onFeaturedChange?: (id: string | null) => void;
  pickedPhotos: PickedPhoto[];
  ownerId?: string;
}) {
  const [view, setView] = useState<"album" | "grid" | "pick" | "analytics">("grid");
  const [lbAlbum, setLbAlbum] = useState<LightboxPhoto[]>([]);
  const [lbIndex, setLbIndex] = useState<number | null>(null);
  const cardW = useCardWidth();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const albums: Album[] = useMemo(() => {
    const map = new Map<string, AlbumPhoto[]>();
    for (const p of initialPhotos) {
      const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
      const key = p.camera_model ?? "その他";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push({ id: p.id, imageUrl: url, title: p.title, camera_model: p.camera_model, width: p.width, height: p.height, shutter_speed: p.shutter_speed, f_number: p.f_number, iso: p.iso, focal_length_mm: p.focal_length_mm });
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([cameraModel, photos]) => ({ cameraModel, photos }));
  }, [initialPhotos, base]);

  function openAlbum(album: Album, i: number) {
    setLbAlbum(album.photos.map((p) => ({ id: p.id, imageUrl: p.imageUrl, title: p.title, camera_model: p.camera_model, specs: buildSpecs(p), width: p.width, height: p.height })));
    setLbIndex(i);
  }

  const lbPrev = useCallback(() => setLbIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const lbNext = useCallback(() => setLbIndex((i) => (i != null && i != null && i < lbAlbum.length - 1 ? i + 1 : i)), [lbAlbum.length]);
  const lbClose = useCallback(() => setLbIndex(null), []);

  return (
    <>
      {lbIndex != null && (
        <PhotoLightbox photos={lbAlbum} index={lbIndex} onClose={lbClose} onPrev={lbPrev} onNext={lbNext} />
      )}

      {/* トグル */}
      <div className="flex items-center justify-center border-b border-white/10 py-3 px-4">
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
          <button
            type="button"
            onClick={() => setView("analytics")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${view === "analytics" ? "bg-white/10 text-[#ece8e1]" : "text-[#7a756d] hover:text-[#ece8e1]"}`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            分析
          </button>
        </div>
      </div>

      {view === "analytics" ? (
        <div className="px-4 py-6 sm:px-8">
          <AnalyticsClient photos={initialPhotos} />
        </div>
      ) : view === "pick" ? (
        <PickedGrid photos={pickedPhotos} />
      ) : view === "album" ? (
        <div className="flex flex-wrap justify-center gap-x-18 gap-y-28 px-6 pt-28 pb-16 sm:gap-x-30 sm:px-10">
          {initialPhotos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
              <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
            </div>
          ) : (
            albums.map((album) => (
              <AlbumStack key={album.cameraModel} album={album} cardW={cardW} onOpen={(i) => openAlbum(album, i)} />
            ))
          )}
        </div>
      ) : (
        initialPhotos.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
            <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
          </div>
        ) : (
          <PhotoGrid photos={initialPhotos} featuredId={featuredId} onFeaturedChange={onFeaturedChange} ownerId={ownerId} />
        )
      )}
    </>
  );
}

// ── Main Component ───────────────────────────────────────────
type Props = { profile: ProfileRow | null; photos: ProfilePhoto[]; pickedPhotos: PickedPhoto[]; followerCount: number; followingCount: number };

export function ProfileForm({ profile, photos, pickedPhotos, followerCount, followingCount }: Props) {
  const [editing, setEditing] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile?.avatar_url ?? null);
  const [avatarUrl, setAvatarUrl] = useState<string>(profile?.avatar_url ?? "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(profile?.featured_photo_id ?? null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const gearInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [bioLength, setBioLength] = useState(profile?.bio?.length ?? 0);

  const handleFeaturedChange = useCallback((id: string | null) => {
    setFeaturedId(id);
  }, []);

  const cameraModels = useMemo(() => {
    const seen = new Set<string>();
    for (const p of photos) {
      if (p.camera_model) seen.add(p.camera_model);
    }
    return [...seen];
  }, [photos]);
  const [state, formAction] = useActionState(upsertProfile, {});

  const initial = profile?.display_name?.[0]?.toUpperCase() ?? "?";

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Reset input so same file can be re-selected
    e.target.value = "";
    setCropFile(file);
  }

  async function handleCropConfirm(blob: Blob) {
    setCropFile(null);
    const previewUrl = URL.createObjectURL(blob);
    setAvatarPreview(previewUrl);
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("avatar", blob, "avatar.webp");
      const result = await uploadAvatar(fd);
      if (result.url) {
        setAvatarUrl(result.url);
        // Replace object URL with the real URL
        setAvatarPreview(result.url);
      }
    } finally {
      setUploadingAvatar(false);
    }
  }

  function handleCancel() {
    setEditing(false);
    setAvatarPreview(profile?.avatar_url ?? null);
    setAvatarUrl(profile?.avatar_url ?? "");
  }

  return (
    <div className="w-full mx-auto max-w-7xl">
      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          onConfirm={handleCropConfirm}
          onCancel={() => setCropFile(null)}
        />
      )}

      {/* ── Edit Profile Modal ── */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) handleCancel(); }}
        >
          <form
            action={(fd) => {
              fd.set("avatar_url", avatarUrl);
              startTransition(() => { formAction(fd); setEditing(false); });
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/[0.07] bg-[#0f0f11] sm:rounded-3xl"
            style={{ maxHeight: "92dvh" }}
          >
            {/* Sticky header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.07] bg-[#0f0f11] px-5 py-4">
              <button
                type="button"
                onClick={handleCancel}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-[#ece8e1] transition hover:bg-white/[0.13]"
              >
                <X className="h-4 w-4" />
              </button>
              <h2 className="text-sm font-semibold text-[#ece8e1]">プロフィールを編集</h2>
              <button
                type="submit"
                disabled={isPending || uploadingAvatar}
                className="inline-flex h-8 items-center rounded-full bg-[#ece8e1] px-5 text-xs font-semibold text-[#0a0a0b] transition hover:bg-white disabled:opacity-40"
              >
                {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : "保存"}
              </button>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto">
              {/* Avatar section */}
              <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-[#111113] to-[#0f0f11] py-8">
                <div
                  className="group relative cursor-pointer"
                  style={{ width: 104, height: 104 }}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {/* Image container — relative so Image fill clips correctly */}
                  <div className="relative h-full w-full overflow-hidden rounded-full bg-[#1c1c1f] ring-2 ring-white/15 transition group-hover:ring-[#d4b16a]/50">
                    {avatarPreview
                      ? <Image src={avatarPreview} alt="avatar" fill className="object-cover" sizes="104px" unoptimized />
                      : <div className="flex h-full w-full items-center justify-center text-3xl font-light text-[#7a756d]">{initial}</div>
                    }
                  </div>
                  {/* Hover overlay */}
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition group-hover:opacity-100">
                    {uploadingAvatar
                      ? <Loader2 className="h-5 w-5 animate-spin text-white" />
                      : <Camera className="h-5 w-5 text-white" />
                    }
                  </div>
                  {/* Camera badge */}
                  <div className="absolute bottom-0.5 right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#0f0f11] bg-[#d4b16a]">
                    <Camera className="h-3.5 w-3.5 text-[#0a0a0b]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="text-xs font-medium text-[#d4b16a] transition hover:text-[#e0c07a]"
                >
                  写真を変更
                </button>
                <input ref={avatarInputRef} type="file" accept="image/*" className="sr-only" onChange={handleAvatarChange} />
              </div>

              {/* Fields */}
              <div className="divide-y divide-white/[0.06]">
                <div className="px-6 py-4">
                  <label className="mb-2 block text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">表示名</label>
                  <input
                    name="display_name"
                    type="text"
                    defaultValue={profile?.display_name ?? ""}
                    placeholder="あなたの名前"
                    className="w-full bg-transparent text-sm text-[#ece8e1] placeholder-[#3e3a36] outline-none"
                  />
                </div>

                <div className="px-6 py-4">
                  <label className="mb-2 block text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">ユーザーID</label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm text-[#4a4642]">@</span>
                    <input
                      name="username"
                      type="text"
                      defaultValue={profile?.username ?? ""}
                      placeholder="your_id"
                      className="flex-1 bg-transparent text-sm text-[#ece8e1] placeholder-[#3e3a36] outline-none"
                    />
                  </div>
                  <p className="mt-2 text-[10px] text-[#3e3a36]">3〜20文字、英小文字・数字・_のみ</p>
                </div>

                <div className="px-6 py-4">
                  <label className="mb-2 block text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">メイン機材</label>
                  <input
                    ref={gearInputRef}
                    name="gear"
                    type="text"
                    defaultValue={profile?.gear ?? ""}
                    placeholder="例: Sony α7IV + 50mm f/1.4"
                    className="w-full bg-transparent text-sm text-[#ece8e1] placeholder-[#3e3a36] outline-none"
                  />
                  {cameraModels.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {cameraModels.map((model) => (
                        <button
                          key={model}
                          type="button"
                          onClick={() => { if (gearInputRef.current) gearInputRef.current.value = model; }}
                          className="rounded-full border border-white/10 px-2.5 py-0.5 text-[10px] text-[#7a756d] transition hover:border-[#d4b16a]/40 hover:text-[#d4b16a]"
                        >
                          {model}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="px-6 py-4">
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">自己紹介</label>
                    <span className={`text-[10px] transition ${bioLength >= 140 ? "text-[#d4b16a]" : "text-[#3e3a36]"}`}>
                      {bioLength}/160
                    </span>
                  </div>
                  <textarea
                    name="bio"
                    rows={4}
                    defaultValue={profile?.bio ?? ""}
                    placeholder="撮影スタイルや活動拠点など"
                    maxLength={160}
                    onChange={(e) => setBioLength(e.target.value.length)}
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-[#ece8e1] placeholder-[#3e3a36] outline-none"
                  />
                </div>
              </div>

              {state.error && (
                <div className="mx-6 my-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                  {state.error}
                </div>
              )}

              <div className="h-6" />
            </div>
          </form>
        </div>
      )}

      {/* ── Profile Header ── */}
      <div className="border-b-2 border-white/10 px-4 py-8 sm:px-8">
        <div className="flex flex-col items-center gap-5">
          <ProfileHeader
            profileId={profile?.id ?? ""}
            avatarUrl={profile?.avatar_url ?? null}
            displayName={profile?.display_name ?? null}
            username={profile?.username ?? null}
            bio={profile?.bio ?? null}
            photoCount={photos.length}
            followerCount={followerCount}
            followingCount={followingCount}
          />

          {/* アクションボタン */}
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-2 rounded-lg border-2 border-white/10 px-4 py-1.5 text-xs font-medium text-[#ece8e1] transition hover:bg-white/10"
            >
              <Pencil className="h-3 w-3" />
              プロフィールを編集
            </button>
            <SignOutButton>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-white/10 px-4 py-1.5 text-xs font-medium text-[#7a756d] transition hover:bg-white/10 hover:text-[#ece8e1] md:hidden"
              >
                <LogOut className="h-3 w-3" />
                ログアウト
              </button>
            </SignOutButton>
          </div>
        </div>
      </div>

      {/* ── Photos ── */}
      <PhotoSection photos={photos} featuredId={featuredId} onFeaturedChange={handleFeaturedChange} pickedPhotos={pickedPhotos} ownerId={profile?.id ?? undefined} />
    </div>
  );
}
