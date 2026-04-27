export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="columns-2 sm:columns-3 lg:columns-4 gap-3">
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            className="mb-3 break-inside-avoid rounded-xl bg-white/5 animate-pulse"
            style={{ height: `${180 + (i % 3) * 60}px` }}
          />
        ))}
      </div>
    </div>
  );
}
