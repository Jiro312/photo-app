export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-center px-6">
      <p className="text-4xl">📷</p>
      <h1 className="text-lg font-semibold text-[#ece8e1]">オフラインです</h1>
      <p className="text-sm text-[#7a756d]">
        インターネット接続を確認してもう一度お試しください。
      </p>
    </div>
  );
}
