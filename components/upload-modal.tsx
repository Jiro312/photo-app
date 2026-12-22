"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  X, ImagePlus, Loader2, CheckCircle, ChevronDown, ChevronUp,
} from "lucide-react";
import { uploadPhoto } from "@/app/actions/photo";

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

type ExifResult = { fields: Partial<ExifFields>; shotAt: string | null };
type ItemStatus = "processing" | "ready" | "uploading" | "done" | "error";

type UploadItem = {
  id: string;
  file: File;
  preview: string | null;
  uploadBlob: Blob | null;
  title: string;
  fields: ExifFields;
  shotAt: string | null;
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
    const raw = await exifr.parse(file, { reviveValues: true, mergeOutput: true, gps: false });
    if (!raw || typeof raw !== "object") return { fields: {}, shotAt: null };
    const r = raw as Record<string, unknown>;

    const fNum = rationalToNumber(r.FNumber);
    const shutterSec = rationalToNumber(r.ExposureTime);
    const focalMm = rationalToNumber(r.FocalLength) ?? rationalToNumber(r.FocalLengthIn35mmFormat);
    const isoRaw = r.ISO ?? r.ISOSpeedRatings;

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
      shotAt,
    };
  } catch {
    return { fields: {}, shotAt: null };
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

// ── Modal ────────────────────────────────────────────────────
type Props = { open: boolean; onClose: () => void };

export function UploadModal({ open, onClose }: Props) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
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

  const processFiles = useCallback((files: File[]) => {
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
        showExifEdit: false,
        sizeAlert: file.size > MAX_FREE_BYTES,
        status: "processing" as ItemStatus,
        error: null,
      }));

      Promise.all(newItems.map(async (item) => {
        try {
          const [{ previewUrl, uploadBlob }, exif] = await Promise.all([
            buildPreview(item.file),
            extractExif(item.file),
          ]);
          previewUrlsRef.current.set(item.id, previewUrl);
          setItems((s) => s.map((it) => it.id !== item.id ? it : {
            ...it,
            preview: previewUrl,
            uploadBlob,
            fields: { ...EMPTY_FIELDS, ...exif.fields },
            shotAt: exif.shotAt,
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

  const onFilesChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    processFiles(files);
  }, [processFiles]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(Array.from(e.dataTransfer.files));
  }, [processFiles]);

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

        const result = await uploadPhoto(fd);
        setItems((s) => s.map((it) => it.id !== item.id ? it : {
          ...it,
          status: result.error ? "error" : "done",
          error: result.error ?? null,
        }));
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

  const anyBusy = items.some((it) => it.status === "processing" || it.status === "uploading");
  const readyCount = items.filter((it) => it.status === "ready").length;
  const isEmpty = items.length === 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.8)" }}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div
        className={`relative flex w-full flex-col overflow-hidden rounded-t-3xl border bg-[#0d0d0f] shadow-2xl transition-colors duration-150 sm:rounded-2xl ${isDragging ? "border-[#d4b16a]/40" : "border-white/[0.07]"}`}
        style={{ maxHeight: "92dvh", maxWidth: isEmpty ? "460px" : "540px" }}
      >
        {/* ── Header ── */}
        <div className="flex shrink-0 items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-[#ece8e1]">新しい投稿</span>
            {items.length > 0 && (
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-[#5c5852]">
                {items.length} / {MAX_ITEMS}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06] text-[#7a756d] transition hover:bg-white/10 hover:text-[#ece8e1]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {isEmpty ? (
          /* ── ドロップゾーン ── */
          <label
            className={`mx-4 mb-5 flex cursor-pointer flex-col items-center justify-center gap-5 rounded-2xl border-2 border-dashed py-16 transition-all ${
              isDragging
                ? "border-[#d4b16a]/50 bg-[#d4b16a]/[0.03]"
                : "border-white/[0.07] hover:border-white/[0.13] hover:bg-white/[0.015]"
            }`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false); }}
            onDrop={onDrop}
          >
            <div className={`flex h-16 w-16 items-center justify-center rounded-2xl transition-colors ${isDragging ? "bg-[#d4b16a]/15 text-[#d4b16a]" : "bg-white/[0.05] text-[#4a4642]"}`}>
              <ImagePlus className="h-8 w-8" strokeWidth={1.5} />
            </div>
            <div className="text-center">
              <p className="text-[15px] font-medium text-[#ece8e1]">
                {isDragging ? "ここにドロップ" : "写真をアップロード"}
              </p>
              {!isDragging && (
                <p className="mt-1.5 text-xs text-[#3d3a36]">
                  ドラッグ＆ドロップ、またはクリックして選択
                </p>
              )}
            </div>
            <p className="text-[11px] text-[#2a2826]">JPEG · PNG · HEIC · 最大 {MAX_ITEMS} 枚</p>
            <input type="file" accept="image/*,.heic,.heif" multiple className="sr-only" onChange={onFilesChange} />
          </label>
        ) : (
          /* ── ファイルリスト ── */
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-2">

              {items.map((item) => (
                <div
                  key={item.id}
                  className={`overflow-hidden rounded-2xl border transition-colors ${item.status === "error" ? "border-red-500/20 bg-red-500/[0.03]" : "border-white/[0.06] bg-[#111113]"}`}
                >
                  <div className="flex gap-3.5 p-3.5">
                    {/* サムネイル */}
                    <div className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-[#1a1a1c]">
                      {item.preview
                        ? <img src={item.preview} alt="" className="h-full w-full object-cover" />
                        : <div className="flex h-full w-full items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-[#4a4642]" /></div>
                      }
                      {(item.status === "uploading" || item.status === "processing") && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
                          <Loader2 className="h-5 w-5 animate-spin text-white" />
                        </div>
                      )}
                      {item.status === "done" && (
                        <div className="absolute inset-0 flex items-center justify-center bg-emerald-950/70">
                          <CheckCircle className="h-6 w-6 text-emerald-400" />
                        </div>
                      )}
                    </div>

                    {/* 右側 */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                      {/* タイトル + 削除 */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateItem(item.id, { title: e.target.value })}
                          placeholder="タイトルを追加"
                          disabled={item.status !== "ready"}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#ece8e1] placeholder-[#2e2c2a] outline-none disabled:opacity-50"
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          disabled={item.status === "uploading" || item.status === "processing"}
                          className="shrink-0 rounded-full p-1 text-[#333] transition hover:bg-white/[0.06] hover:text-[#ece8e1] disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* EXIF ピル */}
                      {(item.fields.model || item.fields.make) && (
                        <div className="flex flex-wrap gap-1">
                          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-[#7a756d]">
                            {item.fields.model || item.fields.make}
                          </span>
                          {[
                            item.fields.shutter,
                            item.fields.fNumber,
                            item.fields.iso && `ISO ${item.fields.iso}`,
                            item.fields.focalLength && `${item.fields.focalLength}mm`,
                          ].filter(Boolean).map((v, i) => (
                            <span key={i} className="rounded-full bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-[#3d3a36]">{v}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* EXIF 編集 */}
                  {item.status === "ready" && (
                    <>
                      <div className="border-t border-white/[0.04] px-3.5 py-2">
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { showExifEdit: !item.showExifEdit })}
                          className="flex items-center gap-1 text-[10px] text-[#2e2c2a] transition hover:text-[#7a756d]"
                        >
                          {item.showExifEdit ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          EXIF を{item.showExifEdit ? "閉じる" : "編集"}
                        </button>
                      </div>
                      {item.showExifEdit && (
                        <div className="border-t border-white/[0.04] px-3.5 pb-3.5 pt-3">
                          <div className="grid grid-cols-3 gap-2">
                            {([
                              ["メーカー", "make"], ["モデル", "model"], ["絞り", "fNumber"],
                              ["シャッター", "shutter"], ["ISO", "iso"], ["焦点距離 mm", "focalLength"],
                            ] as [string, keyof ExifFields][]).map(([label, key]) => (
                              <div key={key}>
                                <p className="mb-1 text-[9px] uppercase tracking-wider text-[#2a2826]">{label}</p>
                                <input
                                  type="text"
                                  value={item.fields[key]}
                                  onChange={(e) => updateItem(item.id, { fields: { ...item.fields, [key]: e.target.value } })}
                                  className="w-full rounded-lg border border-white/[0.06] bg-[#0a0a0c] px-2 py-1.5 text-[11px] text-[#ece8e1] outline-none transition focus:border-white/15"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {item.error && (
                    <p className="px-3.5 pb-3 text-xs text-red-400">{item.error}</p>
                  )}
                </div>
              ))}

              {/* さらに追加 */}
              {items.length < MAX_ITEMS && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-dashed border-white/[0.06] px-4 py-3 transition hover:border-white/10 disabled:opacity-40">
                  <ImagePlus className="h-4 w-4 shrink-0 text-[#2e2c2a]" />
                  <span className="text-xs text-[#2e2c2a]">さらに追加 — あと {MAX_ITEMS - items.length} 枚</span>
                  <input type="file" accept="image/*,.heic,.heif" multiple className="sr-only" onChange={onFilesChange} disabled={anyBusy} />
                </label>
              )}
            </div>

            {/* ── Footer ── */}
            <div className="shrink-0 px-4 py-4">
              <button
                type="submit"
                disabled={anyBusy || readyCount === 0}
                className="w-full rounded-2xl bg-[#ece8e1] py-3.5 text-sm font-semibold text-[#0a0a0b] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-20"
              >
                {anyBusy ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    アップロード中...
                  </span>
                ) : (
                  `${readyCount} 枚を投稿する`
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
