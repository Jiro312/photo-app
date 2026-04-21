"use client";

import { useMemo } from "react";
import {
  ResponsiveContainer, LineChart, Line,
  XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import { computeDna, buildMonthlyData, buildTimeHeatmap, type PhotoForDna } from "@/lib/shooting-dna";
import { aggregateExif, type ExifSample, type BucketCount } from "@/lib/exif-aggregate";

type Photo = PhotoForDna & { shot_at?: string | null; created_at: string };
type Props = { photos: Photo[] };

// ── DNA バッジ ────────────────────────────────────────────────
function DnaGrid({ photos }: { photos: Photo[] }) {
  const tags = useMemo(() => computeDna(photos), [photos]);
  if (tags.length === 0) return null;

  return (
    <div className="grid grid-cols-3 gap-3">
      {tags.map((tag) => (
        <div
          key={tag.key}
          className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-transparent p-5"
        >
          <span className="text-4xl">{tag.emoji}</span>
          <div>
            <p className="text-sm font-semibold text-[#ece8e1]">{tag.label}</p>
            <p className="mt-0.5 text-xs text-[#7a756d]">{tag.description}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── サマリー（インライン・ミニマル） ──────────────────────────
function StatRow({ total, topCamera, topCameraCount, avgFocal, avgIso }: {
  total: number; topCamera: string; topCameraCount: number;
  avgFocal: string; avgIso: string;
}) {
  const items = [
    { label: "投稿数", value: String(total) },
    { label: "メインカメラ", value: topCamera, sub: `${topCameraCount}枚` },
    { label: "平均焦点距離", value: avgFocal },
    { label: "平均ISO", value: avgIso },
  ];

  return (
    <div className="flex flex-wrap justify-center gap-x-10 gap-y-4 border-b border-white/10 pb-6">
      {items.map((it) => (
        <div key={it.label} className="text-center">
          <p className="text-2xl font-semibold tabular-nums text-[#ece8e1]">{it.value}</p>
          {it.sub && <p className="text-[10px] text-[#5c5852]">{it.sub}</p>}
          <p className="mt-1 text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">{it.label}</p>
        </div>
      ))}
    </div>
  );
}

// ── 月別折れ線グラフ ──────────────────────────────────────────
function MonthlyChart({ photos }: { photos: Photo[] }) {
  const data = useMemo(() => buildMonthlyData(photos), [photos]);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#121214] p-5">
      <h3 className="mb-4 text-sm font-medium text-[#ece8e1]">月別投稿数</h3>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
          <XAxis
            dataKey="month"
            tick={{ fill: "#7a756d", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: "#7a756d", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{ background: "#121214", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: "#ece8e1" }}
            itemStyle={{ color: "#d4b16a" }}
            formatter={(v) => [`${v} 枚`, ""]}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke="#d4b16a"
            strokeWidth={2}
            dot={{ fill: "#d4b16a", r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── 時間帯ヒートマップ ────────────────────────────────────────
const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"];

function timeHeatColor(count: number, max: number): string {
  if (count === 0 || max === 0) return "bg-white/5";
  const t = count / max;
  if (t < 0.2) return "bg-[#8a7344]/30";
  if (t < 0.4) return "bg-[#8a7344]/60";
  if (t < 0.65) return "bg-[#d4b16a]/60";
  if (t < 0.85) return "bg-[#d4b16a]/85";
  return "bg-[#d4b16a]";
}

function TimeHeatmap({ photos }: { photos: Photo[] }) {
  const cells = useMemo(() => buildTimeHeatmap(photos), [photos]);
  const max = Math.max(...cells.map((c) => c.count), 1);

  const grid: number[][] = Array.from({ length: 7 }, (_, w) =>
    Array.from({ length: 24 }, (_, h) => {
      const cell = cells.find((c) => c.weekday === w && c.hour === h);
      return cell?.count ?? 0;
    }),
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121214] p-5">
      <h3 className="mb-4 text-sm font-medium text-[#ece8e1]">時間帯別撮影</h3>
      {/* 時刻ラベル */}
      <div className="mb-1 flex" style={{ paddingLeft: "1.25rem" }}>
        {Array.from({ length: 24 }).map((_, h) => (
          <div key={h} className="w-[calc((100%-1.25rem)/24)] shrink-0 text-center text-[8px] text-[#5c5852]">
            {h % 6 === 0 ? h : ""}
          </div>
        ))}
      </div>
      {/* グリッド */}
      {grid.map((row, w) => (
        <div key={w} className="mb-0.5 flex items-center">
          <div className="w-5 shrink-0 text-right text-[9px] text-[#5c5852] pr-1">
            {WEEKDAYS[w]}
          </div>
          <div className="flex flex-1 gap-px">
            {row.map((count, h) => (
              <div
                key={h}
                title={count > 0 ? `${WEEKDAYS[w]} ${h}時: ${count}枚` : undefined}
                className={`h-4 min-w-0 flex-1 rounded-[2px] transition-opacity hover:opacity-80 ${timeHeatColor(count, max)}`}
              />
            ))}
          </div>
        </div>
      ))}
      {/* 凡例 */}
      <div className="mt-2 flex items-center gap-1.5 pl-5 text-[9px] text-[#5c5852]">
        <span>少</span>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <div key={t} className={`h-3 w-4 rounded-[2px] ${timeHeatColor(Math.round(t * max), max)}`} />
        ))}
        <span>多</span>
      </div>
    </div>
  );
}

// ── 横向き棒グラフ ────────────────────────────────────────────
function HorizontalBar({ title, buckets, maxBars = 8 }: { title: string; buckets: BucketCount[]; maxBars?: number }) {
  const slice = buckets.slice(0, maxBars);
  const max = slice.reduce((m, b) => Math.max(m, b.count), 0) || 1;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#121214] p-5">
      <h3 className="mb-4 text-sm font-medium text-[#ece8e1]">{title}</h3>
      {slice.length === 0 ? (
        <p className="text-sm text-[#7a756d]">データがありません</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {slice.map((b) => (
            <li key={b.label} className="flex items-center gap-2">
              <span className="w-20 shrink-0 truncate text-right text-[11px] text-[#7a756d]">{b.label}</span>
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8a7344] to-[#d4b16a] transition-all duration-500"
                  style={{ width: `${(b.count / max) * 100}%` }}
                />
              </div>
              <span className="w-6 shrink-0 text-right text-[11px] tabular-nums text-[#5c5852]">{b.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── メイン ────────────────────────────────────────────────────
export function AnalyticsClient({ photos }: Props) {
  const hasData = photos.length >= 3;

  const samples: ExifSample[] = photos.map((p) => ({
    focalLengthMm: p.focal_length_mm ?? undefined,
    fNumber: p.f_number ?? undefined,
    iso: p.iso ?? undefined,
    model: p.camera_model ?? undefined,
  }));
  const stats = aggregateExif(samples);

  const topCamera = stats.cameras[0]?.label ?? "—";
  const topCameraCount = stats.cameras[0]?.count ?? 0;
  const avgFocal = stats.avgFocalMm != null ? `${stats.avgFocalMm.toFixed(0)} mm` : "—";
  const avgIso = stats.avgIso != null ? String(Math.round(stats.avgIso)) : "—";

  if (photos.length === 0) {
    return (
      <p className="py-20 text-center text-sm text-[#7a756d]">
        写真をアップロードすると分析が表示されます。
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {/* DNA バッジ */}
      {hasData && <DnaGrid photos={photos} />}

      {/* サマリー */}
      {hasData && (
        <StatRow
          total={stats.total}
          topCamera={topCamera}
          topCameraCount={topCameraCount}
          avgFocal={avgFocal}
          avgIso={avgIso}
        />
      )}

      {/* 折れ線 + ヒートマップ */}
      <div className="grid gap-4 lg:grid-cols-2">
        <MonthlyChart photos={photos} />
        <TimeHeatmap photos={photos} />
      </div>

      {/* 横棒グラフ */}
      {hasData && (
        <div className="grid gap-4 sm:grid-cols-2">
          <HorizontalBar title="焦点距離の分布" buckets={stats.focal} />
          <HorizontalBar title="ISO の分布" buckets={stats.iso} />
          <HorizontalBar title="絞り値（F値）" buckets={stats.aperture} />
          <HorizontalBar title="カメラ / レンズ" buckets={stats.cameras} maxBars={6} />
        </div>
      )}

      {!hasData && (
        <p className="text-sm text-[#7a756d]">
          詳細な分析には写真が 3 枚以上必要です（現在 {photos.length} 枚）。
        </p>
      )}
    </div>
  );
}
