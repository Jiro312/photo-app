"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertCircle, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { aggregateExif, type ExifSample } from "@/lib/exif-aggregate";
import { BarDistribution } from "@/components/bar-distribution";

function rationalToNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (
    v &&
    typeof v === "object" &&
    "numerator" in v &&
    "denominator" in v &&
    typeof (v as { numerator: number }).numerator === "number" &&
    typeof (v as { denominator: number }).denominator === "number"
  ) {
    const { numerator, denominator } = v as {
      numerator: number;
      denominator: number;
    };
    if (denominator !== 0) return numerator / denominator;
  }
  return undefined;
}

function extractSample(raw: Record<string, unknown>): ExifSample {
  const focal =
    rationalToNumber(raw.FocalLength) ??
    rationalToNumber(raw.FocalLengthIn35mmFormat);
  const fNumber = rationalToNumber(raw.FNumber);
  const isoRaw = raw.ISO ?? raw.ISOSpeedRatings;
  const iso =
    typeof isoRaw === "number"
      ? isoRaw
      : Array.isArray(isoRaw) && typeof isoRaw[0] === "number"
        ? isoRaw[0]
        : undefined;
  const make = typeof raw.Make === "string" ? raw.Make.trim() : undefined;
  const model = typeof raw.Model === "string" ? raw.Model.trim() : undefined;
  return {
    focalLengthMm: focal,
    fNumber,
    iso,
    make,
    model,
  };
}

export function ExifAnalyzer() {
  const [samples, setSamples] = useState<ExifSample[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => aggregateExif(samples), [samples]);

  const onFiles = useCallback(async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setError(null);
    setBusy(true);
    try {
      const exifr = (await import("exifr")).default;
      const next: ExifSample[] = [];
      for (const file of Array.from(fileList)) {
        if (!file.type.startsWith("image/")) continue;
        try {
          const raw = await exifr.parse(file, {
            reviveValues: true,
            mergeOutput: true,
          });
          if (raw && typeof raw === "object") {
            next.push(extractSample(raw as Record<string, unknown>));
          } else {
            next.push({});
          }
        } catch {
          next.push({});
        }
      }
      setSamples((prev) => [...prev, ...next]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "読み込みに失敗しました");
    } finally {
      setBusy(false);
    }
  }, []);

  const clear = useCallback(() => {
    setSamples([]);
    setError(null);
  }, []);

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border-2 border-dashed border-white/20 bg-[#121214]/60 p-8 text-center">
        <label className="inline-flex cursor-pointer flex-col items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center bg-[#d4b16a]/15 text-[#d4b16a]">
            {busy ? (
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
            ) : (
              <ImagePlus className="h-6 w-6" aria-hidden />
            )}
          </span>
          <span className="text-sm font-medium text-[#ece8e1]">
            JPEG / HEIC などを選択（複数可）
          </span>
          <span className="text-xs text-[#7a756d]">
            EXIF が埋め込まれた画像ほど解析精度が上がります
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              void onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        {samples.length > 0 && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={clear}
              className="inline-flex items-center gap-2 rounded-lg border-2 border-white/10 px-4 py-2 text-xs font-medium text-[#b8b3ab] transition-colors hover:border-red-400/40 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              結果をクリア
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border-2 border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="読み込んだ枚数"
          value={String(stats.total)}
          hint="EXIF の有無にかかわらずカウント"
        />
        <StatCard
          label="平均焦点距離"
          value={
            stats.avgFocalMm != null
              ? `${stats.avgFocalMm.toFixed(0)} mm`
              : "—"
          }
          hint={`焦点距離が取れた枚数: ${stats.withFocal}`}
        />
        <StatCard
          label="平均 ISO"
          value={stats.avgIso != null ? String(Math.round(stats.avgIso)) : "—"}
          hint={`ISO が取れた枚数: ${stats.withIso}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <BarDistribution title="焦点距離の分布（近似）" buckets={stats.focal} />
        <BarDistribution title="ISO の分布" buckets={stats.iso} />
        <BarDistribution title="絞り値（F値）" buckets={stats.aperture} />
        <BarDistribution
          title="カメラ（Make + Model）"
          buckets={stats.cameras}
          emptyText="機種名が EXIF に含まれない画像のみです"
          maxBars={6}
        />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border-2 border-white/10 bg-[#121214] p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-[#7a756d]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[#ece8e1]">
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[#5c5852]">{hint}</p>
    </div>
  );
}
