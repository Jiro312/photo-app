import type { BucketCount } from "@/lib/exif-aggregate";

type Props = {
  title: string;
  buckets: BucketCount[];
  emptyText?: string;
  maxBars?: number;
};

export function BarDistribution({
  title,
  buckets,
  emptyText = "データがありません",
  maxBars = 8,
}: Props) {
  const slice = buckets.slice(0, maxBars);
  const max = slice.reduce((m, b) => Math.max(m, b.count), 0) || 1;

  return (
    <section className="rounded-2xl border-2 border-white/10 bg-[#121214] p-5">
      <h3 className="mb-4 text-sm font-medium tracking-wide text-[#ece8e1]">
        {title}
      </h3>
      {slice.length === 0 ? (
        <p className="text-sm text-[#7a756d]">{emptyText}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {slice.map((b) => (
            <li key={b.label} className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-[#b8b3ab]">
                <span>{b.label}</span>
                <span>{b.count}</span>
              </div>
              <div className="h-2 overflow-hidden bg-white/5">
                <div
                  className="h-full bg-gradient-to-r from-[#8a7344] to-[#d4b16a]"
                  style={{ width: `${(b.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
