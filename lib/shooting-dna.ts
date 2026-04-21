export type DnaTag = {
  key: string;
  label: string;
  emoji: string;
  description: string;
};

export type PhotoForDna = {
  focal_length_mm?: number | null;
  iso?: number | null;
  f_number?: number | null;
  camera_model?: string | null;
  created_at?: string;
};

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function computeDna(photos: PhotoForDna[]): DnaTag[] {
  if (photos.length < 3) return [];
  const tags: DnaTag[] = [];

  // 焦点距離
  const focals = photos.flatMap((p) => (p.focal_length_mm ? [p.focal_length_mm] : []));
  const focalAvg = avg(focals);
  if (focalAvg !== null && focals.length >= 3) {
    if (focalAvg < 28)
      tags.push({ key: "focal", label: "超広角派", emoji: "🌄", description: `平均 ${Math.round(focalAvg)}mm` });
    else if (focalAvg < 45)
      tags.push({ key: "focal", label: "広角派", emoji: "🏙️", description: `平均 ${Math.round(focalAvg)}mm` });
    else if (focalAvg < 65)
      tags.push({ key: "focal", label: "標準派", emoji: "📷", description: `平均 ${Math.round(focalAvg)}mm` });
    else if (focalAvg < 150)
      tags.push({ key: "focal", label: "中望遠派", emoji: "🎭", description: `平均 ${Math.round(focalAvg)}mm` });
    else
      tags.push({ key: "focal", label: "望遠派", emoji: "🔭", description: `平均 ${Math.round(focalAvg)}mm` });
  }

  // ISO
  const isos = photos.flatMap((p) => (p.iso ? [p.iso] : []));
  const isoAvg = avg(isos);
  if (isoAvg !== null && isos.length >= 3) {
    if (isoAvg < 400)
      tags.push({ key: "iso", label: "晴天派", emoji: "☀️", description: `平均 ISO${Math.round(isoAvg)}` });
    else if (isoAvg < 1600)
      tags.push({ key: "iso", label: "マルチシーン", emoji: "⚡", description: `平均 ISO${Math.round(isoAvg)}` });
    else
      tags.push({ key: "iso", label: "夜景派", emoji: "🌙", description: `平均 ISO${Math.round(isoAvg)}` });
  }

  // F値
  const fnums = photos.flatMap((p) => (p.f_number ? [p.f_number] : []));
  const fnumAvg = avg(fnums);
  if (fnumAvg !== null && fnums.length >= 3) {
    if (fnumAvg < 2.0)
      tags.push({ key: "aperture", label: "ボケ重視", emoji: "🌸", description: `平均 f/${fnumAvg.toFixed(1)}` });
    else if (fnumAvg < 5.6)
      tags.push({ key: "aperture", label: "バランス型", emoji: "⚖️", description: `平均 f/${fnumAvg.toFixed(1)}` });
    else
      tags.push({ key: "aperture", label: "風景派", emoji: "🏔️", description: `平均 f/${fnumAvg.toFixed(1)}` });
  }

  return tags;
}

// カレンダーヒートマップ用のデータを生成
export type CalendarDay = {
  date: string; // YYYY-MM-DD
  count: number;
  month: number; // 0-11
  weekday: number; // 0=Sun...6=Sat
};

export function buildCalendarData(
  photos: { shot_at?: string | null; created_at: string }[],
  weeks = 26,
): { days: CalendarDay[]; monthLabels: { label: string; weekIndex: number }[] } {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  // 開始日を今日から weeks 週前の日曜日に合わせる
  const start = new Date(today);
  start.setDate(today.getDate() - weeks * 7 + 1);
  start.setHours(0, 0, 0, 0);
  // 直前の日曜日に揃える
  start.setDate(start.getDate() - start.getDay());

  // 日付ごとのカウント
  const counts: Record<string, number> = {};
  for (const p of photos) {
    const date = (p.shot_at ?? p.created_at).slice(0, 10);
    counts[date] = (counts[date] ?? 0) + 1;
  }

  const days: CalendarDay[] = [];
  const monthLabels: { label: string; weekIndex: number }[] = [];
  let prevMonth = -1;

  const cur = new Date(start);
  while (cur <= today) {
    const dateStr = cur.toISOString().slice(0, 10);
    const weekIndex = Math.floor(days.length / 7);
    const month = cur.getMonth();

    if (month !== prevMonth && cur.getDay() === 0) {
      monthLabels.push({
        label: `${cur.getMonth() + 1}月`,
        weekIndex,
      });
      prevMonth = month;
    }

    days.push({
      date: dateStr,
      count: counts[dateStr] ?? 0,
      month,
      weekday: cur.getDay(),
    });

    cur.setDate(cur.getDate() + 1);
  }

  return { days, monthLabels };
}

export function calendarIntensity(count: number): string {
  if (count === 0) return "bg-white/5";
  if (count === 1) return "bg-[#8a7344]/50";
  if (count <= 3) return "bg-[#8a7344]/80";
  if (count <= 6) return "bg-[#d4b16a]/80";
  return "bg-[#d4b16a]";
}

// 月別投稿数（折れ線グラフ用）
export function buildMonthlyData(
  photos: { shot_at?: string | null; created_at: string }[],
  months = 12,
): { month: string; count: number }[] {
  const now = new Date();
  const buckets: { month: string; key: string; count: number }[] = [];

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({ month: `${d.getMonth() + 1}月`, key, count: 0 });
  }

  for (const p of photos) {
    const key = (p.shot_at ?? p.created_at).slice(0, 7);
    const b = buckets.find((x) => x.key === key);
    if (b) b.count++;
  }

  return buckets.map(({ month, count }) => ({ month, count }));
}

// 時間帯 × 曜日ヒートマップ（7行×24列）
export type TimeCell = { hour: number; weekday: number; count: number };

export function buildTimeHeatmap(
  photos: { shot_at?: string | null; created_at: string }[],
): TimeCell[] {
  const matrix: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));

  for (const p of photos) {
    const d = new Date(p.shot_at ?? p.created_at);
    const hour = d.getHours();
    const weekday = (d.getDay() + 6) % 7; // 0=月…6=日
    matrix[weekday][hour]++;
  }

  const result: TimeCell[] = [];
  for (let w = 0; w < 7; w++) {
    for (let h = 0; h < 24; h++) {
      result.push({ hour: h, weekday: w, count: matrix[w][h] });
    }
  }
  return result;
}
