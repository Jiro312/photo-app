import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "設定",
};

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-[#f7f4ef]">設定</h1>
    </div>
  );
}
