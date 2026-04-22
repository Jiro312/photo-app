"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  X, ImagePlus, Loader2, MapPin, CheckCircle, Trash2, ChevronDown, ChevronUp,
} from "lucide-react";
import { uploadPhoto } from "@/app/actions/photo";
import { UpgradeModal } from "@/components/upgrade-modal";

const MAX_FREE_BYTES = 10 * 1024 * 1024;
const TARGET_BYTES = 1.5 * 1024 * 1024;
const MAX_LONG_EDGE = 1920;
const MAX_ITEMS = 5;
// ── Types ────────────────────────────────────────────────────
type ExifFields = {
  make: string; model: string; fNumber: string;
  shutter: string; iso: string; focalLength: string;
};
const EMPTY_FIELDS: ExifFields = {
  make: "", model: "", fNumber: "", shutter: "", iso: "", focalLength: "",
};

type GpsResult = { lat: number | null; lng: number | null };
type ExifResult = { fields: Partial<ExifFields>; gps: GpsResult; shotAt: string | null };
type ItemStatus = "processing" | "ready" | "uploading" | "done" | "error";

type UploadItem = {
  id: string;
  file: File;
  preview: string | null;
  uploadBlob: Blob | null;
  title: string;
  fields: ExifFields;
  shotAt: string | null;
  gpsLat: number | null;
  gpsLng: number | null;
  hasExifGps: boolean;
  showMapPicker: boolean;
  showExifEdit: boolean;
  sizeAlert: boolean;
  status: ItemStatus;
  error: string | null;
};

// ── Helpers ──────────────────────────────────────────────────
function rationalToNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v && typeof v === "object" && "numerator" in v && "denominator" in v) {
    const { numerator: n, denominator: d } = v as { numerator: number; denominator: number };
    if (d !== 0) return n / d;
  }
}

async function extractExif(file: File): Promise<ExifResult> {
  try {
    const exifr = (await import("exifr")).default;
    const raw = await exifr.parse(file, { reviveValues: true, mergeOutput: true, gps: true });
    if (!raw || typeof raw !== "object") return { fields: {}, gps: { lat: null, lng: null }, shotAt: null };
    const r = raw as Record<string, unknown>;

    const fNum = rationalToNumber(r.FNumber);
    const shutterSec = rationalToNumber(r.ExposureTime);
    const focalMm = rationalToNumber(r.FocalLength) ?? rationalToNumber(r.FocalLengthIn35mmFormat);
    const isoRaw = r.ISO ?? r.ISOSpeedRatings;

    const lat = typeof r.latitude === "number" ? r.latitude
      : typeof r.GPSLatitude === "number" ? r.GPSLatitude : null;
    const lng = typeof r.longitude === "number" ? r.longitude
      : typeof r.GPSLongitude === "number" ? r.GPSLongitude : null;

    const shotAt = r.DateTimeOriginal instanceof Date
      ? r.DateTimeOriginal.toISOString()
      : null;

    return {
      fields: {
        make: typeof r.Make === "string" ? r.Make.trim() : "",
        model: typeof r.Model === "string" ? r.Model.trim() : "",
        fNumber: fNum != null
          ? `f/${fNum >= 10 ? fNum.toFixed(0) : fNum.toFixed(1).replace(/\.0$/, "")}`
          : "",
        shutter: shutterSec != null && shutterSec > 0
          ? shutterSec >= 1
            ? `${shutterSec.toFixed(1).replace(/\.0$/, "")}s`
            : `1/${Math.round(1 / shutterSec)}`
          : "",
        iso: typeof isoRaw === "number" ? String(Math.round(isoRaw))
          : Array.isArray(isoRaw) && typeof isoRaw[0] === "number"
            ? String(Math.round(isoRaw[0]))
            : "",
        focalLength: focalMm != null ? `${Math.round(focalMm)}` : "",
      },
      gps: { lat, lng },
      shotAt,
    };
  } catch {
    return { fields: {}, gps: { lat: null, lng: null }, shotAt: null } satisfies ExifResult;
  }
}

async function buildResizedPreview(blob: Blob, maxPx: number): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((res, rej) =>
    canvas.toBlob(
      (b) => b ? res(URL.createObjectURL(b)) : rej(new Error("preview failed")),
      "image/jpeg",
      0.75,
    ),
  );
}

async function buildPreview(file: File): Promise<{ previewUrl: string; uploadBlob: Blob }> {
  const isHeic = ["image/heic", "image/heif"].includes(file.type)
    || file.name.toLowerCase().match(/\.heic|\.heif$/) != null;

  if (isHeic) {
    try {
      const heic2any = (await import("heic2any")).default;
      const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.7 });
      const blob = Array.isArray(converted) ? converted[0] : converted;
      const previewUrl = await buildResizedPreview(blob, 800);
      return { previewUrl, uploadBlob: blob };
    } catch {
      return { previewUrl: URL.createObjectURL(file), uploadBlob: file };
    }
  }

  if (file.size > 4 * 1024 * 1024) {
    const previewUrl = await buildResizedPreview(file, 800);
    return { previewUrl, uploadBlob: file };
  }

  return { previewUrl: URL.createObjectURL(file), uploadBlob: file };
}

async function detectImageMime(): Promise<"image/webp" | "image/jpeg"> {
  return new Promise((resolve) => {
    const c = document.createElement("canvas");
    c.width = 1; c.height = 1;
    c.toBlob((b) => resolve(b?.type === "image/webp" ? "image/webp" : "image/jpeg"), "image/webp");
  });
}

async function compressToWebP(src: Blob): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const bitmap = await createImageBitmap(src);
  const scale = Math.min(1, MAX_LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const mimeType = await detectImageMime();
  const blob = await new Promise<Blob>((resolve, reject) => {
    const tryEncode = (q: number) => {
      canvas.toBlob((b) => {
        if (!b) { reject(new Error("Compression failed")); return; }
        if (b.size <= TARGET_BYTES || q <= 0.3) { resolve(b); return; }
        tryEncode(Math.round((q - 0.1) * 10) / 10);
      }, mimeType, q);
    };
    tryEncode(0.9);
  });
  return { blob, width: w, height: h, mimeType };
}

function exifSummary(fields: ExifFields): string {
  return [
    fields.model || fields.make,
    fields.shutter,
    fields.fNumber,
    fields.iso ? `ISO${fields.iso}` : "",
    fields.focalLength ? `${fields.focalLength}mm` : "",
  ].filter(Boolean).join("  ");
}

// ── GPS Picker ───────────────────────────────────────────────
function GpsPicker({
  lat, lng, onChange,
}: {
  lat: number | null; lng: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-0.5">
          <label className="text-[9px] uppercase tracking-widest text-[#7a756d]">緯度</label>
          <input
            type="number"
            step="any"
            value={lat ?? ""}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              onChange(v, lng);
            }}
            placeholder="35.68950"
            className="rounded-lg border border-white/10 bg-transparent px-2.5 py-1.5 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none transition focus:border-white/30"
          />
        </div>
        <div className="flex flex-1 flex-col gap-0.5">
          <label className="text-[9px] uppercase tracking-widest text-[#7a756d]">経度</label>
          <input
            type="number"
            step="any"
            value={lng ?? ""}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              onChange(lat, v);
            }}
            placeholder="139.69171"
            className="rounded-lg border border-white/10 bg-transparent px-2.5 py-1.5 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none transition focus:border-white/30"
          />
        </div>
      </div>
      <p className="text-[10px] text-[#7a756d]">
        {lat != null && lng != null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : "緯度・経度を手動入力"}
      </p>
    </div>
  );
}

// ── Modal ────────────────────────────────────────────────────
type Props = { open: boolean; onClose: () => void };

export function UploadModal({ open, onClose }: Props) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const previewUrlsRef = useRef<Map<string, string>>(new Map());

  const updateItem = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((it) => it.id === id ? { ...it, ...patch } : it));
  }, []);

  const removeItem = useCallback((id: string) => {
    const url = previewUrlsRef.current.get(id);
    if (url) { URL.revokeObjectURL(url); previewUrlsRef.current.delete(id); }
    setItems((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const handleClose = useCallback(() => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    setItems([]);
    onClose();
  }, [onClose]);

  // 全枚完了したら自動クローズ
  useEffect(() => {
    if (items.length > 0 && items.every((it) => it.status === "done")) {
      const t = setTimeout(() => handleClose(), 800);
      return () => clearTimeout(t);
    }
  }, [items, handleClose]);

  const onFilesChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    setItems((prev) => {
      const remaining = MAX_ITEMS - prev.length;
      const allowed = files.slice(0, remaining);
      if (!allowed.length) return prev;

      const newItems: UploadItem[] = allowed.map((file) => ({
        id: crypto.randomUUID(),
        file,
        preview: null,
        uploadBlob: null,
        title: "",
        fields: EMPTY_FIELDS,
        shotAt: null,
        gpsLat: null,
        gpsLng: null,
        hasExifGps: false,
        showMapPicker: false,
        showExifEdit: false,
        sizeAlert: file.size > MAX_FREE_BYTES,
        status: "processing" as ItemStatus,
        error: null,
      }));

      // 非同期処理を開始（setItems外で）
      Promise.all(newItems.map(async (item) => {
        try {
          const [{ previewUrl, uploadBlob }, exif] = await Promise.all([
            buildPreview(item.file),
            extractExif(item.file),
          ]);
          previewUrlsRef.current.set(item.id, previewUrl);
          const hasGps = exif.gps.lat != null && exif.gps.lng != null;
          setItems((s) => s.map((it) => it.id !== item.id ? it : {
            ...it,
            preview: previewUrl,
            uploadBlob,
            fields: { ...EMPTY_FIELDS, ...exif.fields },
            shotAt: exif.shotAt,
            gpsLat: exif.gps.lat,
            gpsLng: exif.gps.lng,
            hasExifGps: hasGps,
            showMapPicker: !hasGps,
            status: "ready",
          }));
        } catch {
          setItems((s) => s.map((it) => it.id !== item.id ? it : {
            ...it,
            status: "error",
            error: "ファイルの読み込みに失敗しました",
          }));
        }
      }));

      return [...prev, ...newItems];
    });
  }, []);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    const targets = items.filter((it) => it.status === "ready" && it.uploadBlob);
    if (targets.length === 0) return;

    setItems((prev) => prev.map((it) =>
      it.status === "ready" ? { ...it, status: "uploading" as ItemStatus } : it,
    ));

    await Promise.all(targets.map(async (item) => {
      try {
        const { blob: compressed, width, height, mimeType } = await compressToWebP(item.uploadBlob!);
        const ext = mimeType === "image/webp" ? "webp" : "jpg";
        const fd = new FormData();
        fd.append("file", new File([compressed], `photo.${ext}`, { type: mimeType }));
        fd.append("mimeType", mimeType);
        fd.append("width", String(width));
        fd.append("height", String(height));
        fd.append("title", item.title);
        fd.append("description", "");
        fd.append("make", item.fields.make);
        fd.append("model", item.fields.model);
        fd.append("fNumber", item.fields.fNumber);
        fd.append("shutter", item.fields.shutter);
        fd.append("iso", item.fields.iso);
        fd.append("focalLength", item.fields.focalLength);
        if (item.shotAt) fd.append("shotAt", item.shotAt);
        if (item.gpsLat != null) fd.append("gpsLat", String(item.gpsLat));
        if (item.gpsLng != null) fd.append("gpsLng", String(item.gpsLng));

        const result = await uploadPhoto(fd);
        if (result.error?.includes("Proプランへのアップグレードが必要")) {
          setShowUpgrade(true);
          setItems((s) => s.map((it) => it.id !== item.id ? it : {
            ...it,
            status: "ready",
            error: null,
          }));
        } else {
          setItems((s) => s.map((it) => it.id !== item.id ? it : {
            ...it,
            status: result.error ? "error" : "done",
            error: result.error ?? null,
          }));
        }
      } catch (err) {
        setItems((s) => s.map((it) => it.id !== item.id ? it : {
          ...it,
          status: "error",
          error: err instanceof Error ? err.message : "アップロードに失敗しました",
        }));
      }
    }));
  }, [items]);

  if (!open) return null;

  if (showUpgrade) {
    return (
      <UpgradeModal
        open
        onClose={() => setShowUpgrade(false)}
      />
    );
  }

  const anyBusy = items.some((it) => it.status === "processing" || it.status === "uploading");
  const readyCount = items.filter((it) => it.status === "ready").length;
  const inputCls = "rounded-lg border border-white/10 bg-transparent px-2.5 py-1.5 text-sm text-[#ece8e1] placeholder-[#7a756d] outline-none transition focus:border-white/30";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div className="relative flex w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-[#0a0a0b] shadow-2xl" style={{ maxHeight: "90dvh" }}>
        {/* Header */}
        <div className="flex flex-shrink-0 items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#ece8e1]">
            新しい投稿
            {items.length > 0 && (
              <span className="ml-2 text-[#7a756d]">({items.length}/{MAX_ITEMS})</span>
            )}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="text-[#7a756d] transition-colors hover:text-[#ece8e1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
            {/* ファイル追加エリア */}
            {items.length < MAX_ITEMS && (
              <label className="flex cursor-pointer items-center justify-center gap-3 rounded-xl border-2 border-dashed border-white/10 py-5 transition hover:border-white/20">
                <ImagePlus className="h-5 w-5 text-[#7a756d]" />
                <span className="text-xs text-[#7a756d]">
                  クリックして画像を追加（最大{MAX_ITEMS}枚・あと{MAX_ITEMS - items.length}枚）
                </span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  className="sr-only"
                  onChange={onFilesChange}
                  disabled={anyBusy}
                />
              </label>
            )}

            {/* 写真カード */}
            {items.map((item) => (
              <div key={item.id} className="rounded-xl border border-white/10 overflow-hidden">
                <div className="flex gap-3 p-3">
                  {/* サムネイル */}
                  <div className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg bg-[#1a1a1b]">
                    {item.preview ? (
                      <img src={item.preview} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Loader2 className="h-5 w-5 animate-spin text-[#7a756d]" />
                      </div>
                    )}
                    {item.status === "uploading" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                        <Loader2 className="h-6 w-6 animate-spin text-white" />
                      </div>
                    )}
                    {item.status === "done" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <CheckCircle className="h-6 w-6 text-green-400" />
                      </div>
                    )}
                  </div>

                  {/* 右側 */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateItem(item.id, { title: e.target.value })}
                        placeholder="タイトル（任意）"
                        className={`flex-1 ${inputCls}`}
                        disabled={item.status === "uploading" || item.status === "done"}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={item.status === "uploading"}
                        className="flex-shrink-0 text-[#7a756d] transition-colors hover:text-red-400 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* EXIF サマリー */}
                    {exifSummary(item.fields) && (
                      <p className="truncate font-mono text-[10px] text-[#7a756d]">
                        {exifSummary(item.fields)}
                      </p>
                    )}

                    {/* GPS / EXIF 編集トグル */}
                    {item.status === "ready" && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {item.hasExifGps && !item.showMapPicker ? (
                          <span className="flex items-center gap-1 text-[10px] text-[#7a756d]">
                            <CheckCircle className="h-3 w-3 text-green-500" />
                            GPS取得済み
                            <button
                              type="button"
                              onClick={() => updateItem(item.id, { showMapPicker: true })}
                              className="ml-1 underline hover:text-[#ece8e1]"
                            >
                              変更
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateItem(item.id, { showMapPicker: !item.showMapPicker })}
                            className="flex items-center gap-1 text-[10px] text-[#7a756d] hover:text-[#ece8e1]"
                          >
                            <MapPin className="h-3 w-3" />
                            {item.showMapPicker ? "地図を閉じる" : "撮影場所を指定"}
                            {item.showMapPicker
                              ? <ChevronUp className="h-3 w-3" />
                              : <ChevronDown className="h-3 w-3" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { showExifEdit: !item.showExifEdit })}
                          className="flex items-center gap-1 text-[10px] text-[#7a756d] hover:text-[#ece8e1]"
                        >
                          {item.showExifEdit ? "EXIFを閉じる" : "EXIFを編集"}
                          {item.showExifEdit
                            ? <ChevronUp className="h-3 w-3" />
                            : <ChevronDown className="h-3 w-3" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* GPS ピッカー */}
                {item.showMapPicker && item.status === "ready" && (
                  <div className="border-t border-white/10 px-3 pb-3 pt-2">
                    <GpsPicker
                      lat={item.gpsLat}
                      lng={item.gpsLng}
                      onChange={(lat, lng) => updateItem(item.id, { gpsLat: lat, gpsLng: lng })}
                    />
                  </div>
                )}

                {/* EXIF 編集 */}
                {item.showExifEdit && item.status === "ready" && (
                  <div className="border-t border-white/10 px-3 pb-3 pt-2">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ["メーカー", "make"], ["モデル", "model"], ["絞り", "fNumber"],
                          ["シャッター", "shutter"], ["ISO", "iso"], ["焦点距離", "focalLength"],
                        ] as [string, keyof ExifFields][]
                      ).map(([label, key]) => (
                        <div key={key} className="flex flex-col gap-0.5">
                          <label className="text-[9px] uppercase tracking-widest text-[#7a756d]">
                            {label}
                          </label>
                          <input
                            type="text"
                            value={item.fields[key]}
                            onChange={(e) =>
                              updateItem(item.id, { fields: { ...item.fields, [key]: e.target.value } })
                            }
                            className={inputCls}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* エラー */}
                {item.error && (
                  <div className="border-t border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {item.error}
                  </div>
                )}

                {/* サイズ警告 */}
                {item.sizeAlert && item.status === "ready" && (
                  <div className="border-t border-white/10 bg-[#1a1a1b] px-3 py-2 text-xs text-[#ece8e1]">
                    Proプランで原寸アップロードが可能になります
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          {items.length > 0 && (
            <div className="flex-shrink-0 border-t border-white/10 px-6 py-4">
              <button
                type="submit"
                disabled={anyBusy || readyCount === 0}
                className="w-full rounded-xl border border-white/10 py-3 text-xs font-semibold uppercase tracking-widest text-[#ece8e1] transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {anyBusy ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    処理中...
                  </span>
                ) : (
                  `${readyCount}枚を投稿する`
                )}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
