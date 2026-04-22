"use client";

import Image from "next/image";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowUpDown, Camera, Eye, EyeOff, GripVertical, ImageOff, LayoutGrid, LibraryBig, Loader2, LogOut, Pencil, Save, X, Grid3X3, Check, Plus, Minus, Zap, Star, Heart } from "lucide-react";
import { SignOutButton } from "@clerk/nextjs";
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, useSortable, rectSortingStrategy, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { upsertProfile, uploadAvatar, deletePhoto, updatePhotoMeta, togglePhotoVisibility, updatePhotoOrder, updateFeaturedPhoto, type ProfileRow, type ProfilePhoto } from "@/app/actions/profile";
import type { PickedPhoto } from "@/app/actions/pick";
import { useMasonryLayout, MASONRY_ROW_PX } from "@/lib/use-masonry";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { PolaroidCaption, buildSpecs } from "@/components/polaroid-caption";
import { ProfileCard } from "@/components/profile-card";
import { UpgradeModal } from "@/components/upgrade-modal";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-2xl border border-white/10 bg-[#121214] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#ece8e1]">アイコンをトリミング</h2>
          <button type="button" onClick={onCancel} className="text-[#7a756d] transition hover:text-[#ece8e1]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-[#7a756d]">ドラッグで位置調整・スライダーでズーム</p>

        {/* 円形プレビュー */}
        <div className="flex justify-center">
          <div
            className="relative overflow-hidden rounded-full border-2 border-white/20 bg-[#0a0a0b]"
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
          </div>
        </div>

        {/* ズームコントロール */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="ズームアウト"
            onClick={() => setZoom((z) => Math.max(ZOOM_MIN, Math.round((z - 0.1) * 100) / 100))}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#7a756d] transition hover:border-white/30 hover:text-[#ece8e1]"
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
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-[#7a756d] transition hover:border-white/30 hover:text-[#ece8e1]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!imgEl}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2.5 text-xs font-medium text-[#ece8e1] transition hover:bg-white/10 disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" />
            確定
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2.5 text-xs font-medium text-[#7a756d] transition hover:bg-white/5"
          >
            <X className="h-3.5 w-3.5" />
            キャンセル
          </button>
        </div>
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

// ── Masonry View ─────────────────────────────────────────────
function MasonryView({ photos, base, onOpen, featuredId, onSetFeatured }: {
  photos: ProfilePhoto[];
  base: string | undefined;
  onOpen: (i: number) => void;
  featuredId?: string | null;
  onSetFeatured?: (id: string | null) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  useMasonryLayout(gridRef, [photos]);

  return (
    <div
      ref={gridRef}
      className="grid grid-cols-2 p-4 sm:grid-cols-4 lg:grid-cols-6 sm:p-6"
      style={{ gridAutoRows: `${MASONRY_ROW_PX}px`, columnGap: 12, rowGap: 0 }}
    >
      {photos.map((p, i) => {
        const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
        const isWide = p.width && p.height && p.width > p.height;
        const isFeatured = featuredId === p.id;
        return (
          <div key={p.id} className={isWide ? "col-span-2" : ""}>
            <div className="relative mb-3">
              <button
                type="button"
                onClick={() => onOpen(i)}
                className="w-full rounded-xl bg-white p-2 pb-3 text-center shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
              >
                <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4" }}>
                  {url ? (
                    <Image src={url} alt={p.title ?? "photo"} fill sizes="(min-width:640px) 40vw, 50vw" className="object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
                  )}
                  {!p.is_public && (
                    <div className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[9px] text-white/80">
                      <EyeOff className="h-2.5 w-2.5" />
                      非公開
                    </div>
                  )}
                </div>
                <div className="mt-2 px-1">
                  <PolaroidCaption model={p.camera_model} specs={buildSpecs(p)} />
                </div>
              </button>
              {/* フィーチャー写真ボタン（常時表示・ピン留めで金色） */}
              {onSetFeatured && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSetFeatured(isFeatured ? null : p.id); }}
                  title={isFeatured ? "カードから外す" : "カードのお気に入りに設定"}
                  className="absolute right-1.5 top-1.5 z-10 rounded-full p-1 shadow transition-colors"
                  style={{
                    background: isFeatured ? "#d4b16a" : "rgba(0,0,0,0.3)",
                    color: isFeatured ? "#fff" : "rgba(255,255,255,0.6)",
                  }}
                >
                  <Star className="h-3.5 w-3.5" fill={isFeatured ? "currentColor" : "none"} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Sortable Card ────────────────────────────────────────────
function SortableCard({ photo, base }: { photo: ProfilePhoto; base: string | undefined }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  const url = photo.cdn_url ?? (photo.storage_path ? `${base}/storage/v1/object/public/photos/${photo.storage_path}` : null);

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      className="rounded-xl bg-white p-2 pb-3 shadow-md"
    >
      <div
        {...attributes}
        {...listeners}
        className="mb-1.5 flex cursor-grab items-center justify-center text-[#bbb] active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </div>
      <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: photo.width && photo.height ? `${photo.width} / ${photo.height}` : "3 / 4" }}>
        {url ? (
          <Image src={url} alt={photo.title ?? "photo"} fill sizes="(min-width: 640px) 20vw, 50vw" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
        )}
      </div>
      <div className="mt-2 px-1">
        <PolaroidCaption model={photo.camera_model} specs={buildSpecs(photo)} />
      </div>
    </div>
  );
}

// ── Photo Grid ───────────────────────────────────────────────
function PhotoGrid({ photos: initialPhotos, featuredId: initialFeaturedId, onFeaturedChange }: {
  photos: ProfilePhoto[];
  featuredId?: string | null;
  onFeaturedChange?: (id: string | null) => void;
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [sortMode, setSortMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editPhoto, setEditPhoto] = useState<ProfilePhoto | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(initialFeaturedId ?? null);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const handleSetFeatured = useCallback(async (id: string | null) => {
    setFeaturedId(id);
    onFeaturedChange?.(id);
    await updateFeaturedPhoto(id);
  }, [onFeaturedChange]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPhotos((ps) => {
      const oldIndex = ps.findIndex((p) => p.id === active.id);
      const newIndex = ps.findIndex((p) => p.id === over.id);
      return arrayMove(ps, oldIndex, newIndex);
    });
  }, []);

  const handleSaveOrder = useCallback(async () => {
    setSaving(true);
    await updatePhotoOrder(photosRef.current.map((p) => p.id));
    setSaving(false);
    setSortMode(false);
  }, []);

  const prev  = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const next  = useCallback(() => setLightboxIndex((i) => (i != null && i < photosRef.current.length - 1 ? i + 1 : i)), []);
  const close = useCallback(() => setLightboxIndex(null), []);

  const handleDelete = useCallback(async (id: string) => {
    const result = await deletePhoto(id);
    if (result.error) return;
    const newPhotos = photosRef.current.filter((p) => p.id !== id);
    setPhotos(newPhotos);
    if (newPhotos.length === 0) {
      setLightboxIndex(null);
    } else {
      setLightboxIndex((idx) => (idx == null ? null : Math.min(idx, newPhotos.length - 1)));
    }
  }, []);

  const handleEdit = useCallback((id: string) => {
    const photo = photosRef.current.find((p) => p.id === id);
    if (photo) setEditPhoto(photo);
  }, []);

  const handleToggleVisibility = useCallback(async (id: string, isPublic: boolean) => {
    const result = await togglePhotoVisibility(id, isPublic);
    if (result.error) return;
    setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, is_public: isPublic } : p)));
  }, []);

  const lbPhotos: LightboxPhoto[] = photos.map((p) => ({
    id: p.id,
    imageUrl: p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
    title: p.title,
    camera_model: p.camera_model,
    specs: buildSpecs(p),
    isPublic: p.is_public,
    width: p.width,
    height: p.height,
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

      {lightboxIndex != null && !sortMode && (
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

      {/* 並び替えモード切替バー */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 sm:px-6">
        {sortMode ? (
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#7a756d]">ドラッグして並び替え</span>
            <button
              type="button"
              onClick={handleSaveOrder}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ece8e1] px-3 py-1.5 text-xs font-semibold text-[#0a0a0b] transition hover:bg-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              保存
            </button>
            <button
              type="button"
              onClick={() => { setPhotos(initialPhotos); setSortMode(false); }}
              className="text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
            >
              キャンセル
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSortMode(true)}
            className="inline-flex items-center gap-1.5 text-xs text-[#7a756d] transition hover:text-[#ece8e1]"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            並び替え
          </button>
        )}
      </div>

      {sortMode ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={photos.map((p) => p.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:p-6">
              {photos.map((p) => (
                <SortableCard key={p.id} photo={p} base={base} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <MasonryView photos={photos} base={base} onOpen={(i) => setLightboxIndex(i)} featuredId={featuredId} onSetFeatured={handleSetFeatured} />
      )}
    </>
  );
}

// ── Picked Photos Grid ────────────────────────────────────────
function PickedGrid({ photos }: { photos: PickedPhoto[] }) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  useMasonryLayout(gridRef, [photos]);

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
      <div
        ref={gridRef}
        className="grid grid-cols-2 p-4 sm:grid-cols-4 lg:grid-cols-6 sm:p-6"
        style={{ gridAutoRows: `${MASONRY_ROW_PX}px`, columnGap: 12, rowGap: 0 }}
      >
        {photos.map((p, i) => {
          const isWide = p.width && p.height && p.width > p.height;
          return (
            <div key={p.id} className={isWide ? "col-span-2" : ""}>
              <div className="relative mb-3">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  className="w-full rounded-xl bg-white p-2 pb-3 text-center shadow-md transition-all duration-200 hover:scale-[1.02] hover:shadow-xl"
                >
                  <div className="relative w-full overflow-hidden rounded-sm bg-[#e8e4df]" style={{ aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : "3 / 4" }}>
                    {p.imageUrl ? (
                      <Image src={p.imageUrl} alt={p.title ?? "photo"} fill sizes="(min-width:640px) 40vw, 50vw" className="object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
                    )}
                  </div>
                  <div className="mt-2 px-1">
                    <PolaroidCaption model={p.camera_model} specs={buildSpecs(p)} />
                  </div>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Photo Section (album + grid toggle) ─────────────────────
function PhotoSection({ photos: initialPhotos, featuredId, onFeaturedChange, pickedPhotos }: {
  photos: ProfilePhoto[];
  featuredId?: string | null;
  onFeaturedChange?: (id: string | null) => void;
  pickedPhotos: PickedPhoto[];
}) {
  const [view, setView] = useState<"album" | "grid" | "pick">("grid");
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
      map.get(key)!.push({ id: p.id, imageUrl: url, title: p.title, camera_model: p.camera_model, width: p.width, height: p.height });
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([cameraModel, photos]) => ({ cameraModel, photos }));
  }, [initialPhotos, base]);

  function openAlbum(album: Album, i: number) {
    setLbAlbum(album.photos.map((p) => ({ id: p.id, imageUrl: p.imageUrl, title: p.title, camera_model: p.camera_model, specs: "", width: p.width, height: p.height })));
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
          <PhotoGrid photos={initialPhotos} featuredId={featuredId} onFeaturedChange={onFeaturedChange} />
        )
      )}
    </>
  );
}

// ── Main Component ───────────────────────────────────────────
type Props = { profile: ProfileRow | null; photos: ProfilePhoto[]; pickedPhotos: PickedPhoto[] };

export function ProfileForm({ profile, photos, pickedPhotos }: Props) {
  const [editing, setEditing] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(profile?.avatar_url ?? null);
  const [avatarUrl, setAvatarUrl] = useState<string>(profile?.avatar_url ?? "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [featuredId, setFeaturedId] = useState<string | null>(profile?.featured_photo_id ?? null);
  const [featuredPhotoUrl, setFeaturedPhotoUrl] = useState<string | null>(profile?.featured_photo_url ?? null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const gearInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const handleFeaturedChange = useCallback((id: string | null) => {
    setFeaturedId(id);
    if (id === null) {
      setFeaturedPhotoUrl(null);
    } else {
      const p = photos.find((ph) => ph.id === id);
      if (p) {
        const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
        setFeaturedPhotoUrl(p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null));
      }
    }
  }, [photos]);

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
    <div className="mx-auto max-w-7xl">
      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          onConfirm={handleCropConfirm}
          onCancel={() => setCropFile(null)}
        />
      )}
      <UpgradeModal open={showUpgrade} onClose={() => setShowUpgrade(false)} />

      {/* ── Profile Header ── */}
      <div className="border-b-2 border-white/10 px-4 py-8 sm:px-8">
        {!editing ? (
          /* 表示モード */
          <div className="flex flex-col items-center space-y-5">
            <ProfileCard
              profile={{
                id: profile?.id,
                username: profile?.username ?? null,
                display_name: profile?.display_name ?? null,
                avatar_url: profile?.avatar_url ?? null,
                bio: profile?.bio ?? null,
                gear: profile?.gear ?? null,
                plan: profile?.plan ?? "free",
              }}
              photos={photos}
              photoCount={photos.length}
              featuredPhotoUrl={featuredPhotoUrl}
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
              {(profile?.plan ?? "free") === "free" && (
                <button
                  type="button"
                  onClick={() => setShowUpgrade(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ece8e1] px-4 py-1.5 text-xs font-semibold text-[#0a0a0b] transition hover:bg-white"
                >
                  <Zap className="h-3 w-3" />
                  Proへアップグレード
                </button>
              )}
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
        ) : (
          /* 編集モード */
          <form
            action={(fd) => {
              fd.set("avatar_url", avatarUrl);
              startTransition(() => { formAction(fd); setEditing(false); });
            }}
            className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-10"
          >
            {/* Avatar edit */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="group relative shrink-0 overflow-hidden rounded-full border-2 border-white/10 bg-[#121214]"
                style={{ width: 96, height: 96 }}
              >
                {avatarPreview
                  ? <Image src={avatarPreview} alt="avatar" fill className="object-cover" sizes="96px" unoptimized />
                  : <span className="flex h-full w-full items-center justify-center text-2xl text-[#7a756d]">{initial}</span>
                }
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                  {uploadingAvatar
                    ? <Loader2 className="h-5 w-5 animate-spin text-white" />
                    : <Camera className="h-5 w-5 text-white" />
                  }
                </span>
              </button>
              <input ref={avatarInputRef} type="file" accept="image/*" className="sr-only" onChange={handleAvatarChange} />
              <span className="text-[10px] text-[#7a756d]">クリックで変更</span>
            </div>

            {/* Fields */}
            <div className="flex-1 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">表示名</label>
                <input name="display_name" type="text" defaultValue={profile?.display_name ?? ""} placeholder="あなたの名前" className={inputClass} />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">ユーザーID（@ハンドル）</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#7a756d]">@</span>
                  <input name="username" type="text" defaultValue={profile?.username ?? ""} placeholder="your_id" className={`${inputClass} pl-7`} />
                </div>
                <p className="text-[10px] text-[#5c5852]">3〜20文字、英小文字・数字・_のみ</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">メイン機材</label>
                <input ref={gearInputRef} name="gear" type="text" defaultValue={profile?.gear ?? ""} placeholder="例: Sony α7IV + 50mm f/1.4" className={inputClass} />
                {cameraModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {cameraModels.map((model) => (
                      <button
                        key={model}
                        type="button"
                        onClick={() => { if (gearInputRef.current) gearInputRef.current.value = model; }}
                        className="rounded-full border border-white/15 px-2.5 py-0.5 text-[10px] text-[#7a756d] transition hover:border-white/30 hover:text-[#ece8e1]"
                      >
                        {model}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">自己紹介</label>
                <textarea name="bio" rows={3} defaultValue={profile?.bio ?? ""} placeholder="撮影スタイルや活動拠点など" className={`${inputClass} resize-none`} />
              </div>

              {state.error && (
                <p className="rounded-lg border-2 border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{state.error}</p>
              )}

              <div className="flex gap-3">
                <button type="submit" disabled={isPending || uploadingAvatar}
                  className="inline-flex items-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2 text-xs font-medium text-[#ece8e1] transition hover:bg-white/10 disabled:opacity-40">
                  {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  保存
                </button>
                <button type="button" onClick={handleCancel}
                  className="inline-flex items-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2 text-xs font-medium text-[#7a756d] transition hover:bg-white/5">
                  <X className="h-3.5 w-3.5" />
                  キャンセル
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ── Photos ── */}
      <PhotoSection photos={photos} featuredId={featuredId} onFeaturedChange={handleFeaturedChange} pickedPhotos={pickedPhotos} />
    </div>
  );
}
