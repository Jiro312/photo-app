export default function Loading() {
  return (
    <div className="flex min-h-[calc(100vh-93px)] items-center justify-center">
      <div
        className="w-96 rounded-xl bg-white/5 animate-pulse"
        style={{
          height: "540px",
          boxShadow: "0 8px 48px 8px rgba(0,0,0,0.6)",
        }}
      />
    </div>
  );
}
