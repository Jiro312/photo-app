"use client";

import { computeDna, buildCalendarData, calendarIntensity, type PhotoForDna } from "@/lib/shooting-dna";
import { aggregateExif, type ExifSample } from "@/lib/exif-aggregate";
import { BarDistribution } from "@/components/bar-distribution";

type Props = {
  photos: (PhotoForDna & { shot_at?: string | null; created_at: string })[]; // ログイン済みの投稿写真（空ならゲスト）
};

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border-2 border-white/10 bg-[#121214] p-5">
      <p className="text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[#ece8e1]">{value}</p>
      {sub && <p className="mt-1 text-[10px] text-[#5c5852]">{sub}</p>}
    </div>
  );
}

function ContributionCalendar({ photos }: { photos: { shot_at?: string | null; created_at: string }[] }) {
  const { days, monthLabels } = buildCalendarData(photos, 26);
  const totalWeeks = Math.ceil(days.length / 7);
  const DAYS = ["日", "月", "火", "水", "木", "金", "土"];

  // weeks[w][d] = day or null
  const weeks: (typeof days[number] | null)[][] = Array.from({ length: totalWeeks }, () =>
    Array(7).fill(null),
  );
  for (const day of days) {
    const flatIdx = days.indexOf(day);
    const w = Math.floor(flatIdx / 7);
    const d = flatIdx % 7;
    weeks[w][d] = day;
  }

  return (
    <div className="rounded-2xl border-2 border-white/10 bg-[#121214] p-5">
      <h3 className="mb-4 text-sm font-medium tracking-wide text-[#ece8e1]">フォトカレンダー</h3>
      <div className="overflow-x-auto">
        <div className="min-w-max">
          {/* 月ラベル */}
          <div className="mb-1 flex" style={{ marginLeft: "2rem" }}>
            {Array.from({ length: totalWeeks }).map((_, w) => {
              const label = monthLabels.find((m) => m.weekIndex === w);
              return (
                <div key={w} className="w-3.5 shrink-0 text-[9px] text-[#5c5852]">
                  {label ? label.label : ""}
                </div>
              );
            })}
          </div>
          {/* グリッド */}
          <div className="flex gap-0.5">
            {/* 曜日ラベル */}
            <div className="mr-1 flex flex-col gap-0.5">
              {DAYS.map((d, i) => (
                <div key={d} className={`flex h-3.5 w-5 items-center text-[9px] text-[#5c5852] ${i % 2 === 1 ? "" : "opacity-0"}`}>
                  {d}
                </div>
              ))}
            </div>
            {/* 週ごとのカラム */}
            {weeks.map((week, w) => (
              <div key={w} className="flex flex-col gap-0.5">
                {week.map((day, d) =>
                  day ? (
                    <div
                      key={d}
                      title={day.count > 0 ? `${day.date}: ${day.count}枚` : day.date}
                      className={`h-3.5 w-3.5 rounded-[2px] ${calendarIntensity(day.count)}`}
                    />
                  ) : (
                    <div key={d} className="h-3.5 w-3.5" />
                  ),
                )}
              </div>
            ))}
          </div>
          {/* 凡例 */}
          <div className="mt-3 flex items-center gap-1.5 text-[9px] text-[#5c5852]">
            <span>少</span>
            {[0, 1, 2, 4, 7].map((n) => (
              <div key={n} className={`h-3 w-3 rounded-[2px] ${calendarIntensity(n)}`} />
            ))}
            <span>多</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsClient({ photos }: Props) {
  const hasData = photos.length >= 3;

  const dna = computeDna(photos);

  const samples: ExifSample[] = photos.map((p) => ({
    focalLengthMm: p.focal_length_mm ?? undefined,
    fNumber: p.f_number ?? undefined,
    iso: p.iso ?? undefined,
    model: p.camera_model ?? undefined,
  }));
  const stats = aggregateExif(samples);

  const topCamera = stats.cameras[0]?.label ?? "—";
  const avgFocal = stats.avgFocalMm != null ? `${stats.avgFocalMm.toFixed(0)} mm` : "—";
  const avgIso = stats.avgIso != null ? String(Math.round(stats.avgIso)) : "—";

  return (
    <div className="space-y-8">
      {/* 撮影DNA */}
      {hasData && (
        <div className="rounded-2xl border-2 border-white/10 bg-[#121214] p-6">
          <p className="mb-3 text-[10px] font-medium uppercase tracking-widest text-[#7a756d]">
            撮影 DNA
          </p>
          <div className="flex flex-wrap gap-2">
            {dna.map((tag) => (
              <span
                key={tag.key}
                title={tag.description}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-[#ece8e1]"
              >
                <span className="text-base">{tag.emoji}</span>
                <span>{tag.label}</span>
                <span className="text-[10px] text-[#7a756d]">({tag.description})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* サマリーカード */}
      {hasData && (
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCard label="投稿数" value={String(stats.total)} sub="公開写真" />
          <StatCard label="最多使用カメラ" value={topCamera} sub={`${stats.cameras[0]?.count ?? 0}枚`} />
          <StatCard label="平均焦点距離" value={avgFocal} sub={`${stats.withFocal}枚のデータから`} />
          <StatCard label="平均ISO" value={avgIso} sub={`${stats.withIso}枚のデータから`} />
        </div>
      )}

      {/* グラフ */}
      {hasData && (
        <div className="grid gap-4 lg:grid-cols-2">
          <BarDistribution title="焦点距離の分布" buckets={stats.focal} />
          <BarDistribution title="ISO の分布" buckets={stats.iso} />
          <BarDistribution title="絞り値（F値）" buckets={stats.aperture} />
          <BarDistribution title="カメラ / レンズ" buckets={stats.cameras} maxBars={6} />
        </div>
      )}

      {/* 投稿カレンダー */}
      {photos.length > 0 && <ContributionCalendar photos={photos} />}

      {/* データが少ない場合のメッセージ */}
      {!hasData && photos.length > 0 && (
        <p className="text-sm text-[#7a756d]">
          データを解析するには写真が 3 枚以上必要です（現在 {photos.length} 枚）。
        </p>
      )}

    </div>
  );
}
