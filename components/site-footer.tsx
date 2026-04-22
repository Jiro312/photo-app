"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === "/") return null;

  return (
    <footer className="site-footer mt-auto border-t border-white/10 bg-[#080809] py-5 text-xs text-[#5c5852]">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 sm:flex-row sm:justify-between sm:px-6">
        <p>© 2026 Ichigo Ichie</p>
        <div className="flex items-center gap-4">
          <Link href="/terms" className="transition hover:text-[#ece8e1]">利用規約</Link>
          <Link href="/privacy" className="transition hover:text-[#ece8e1]">プライバシーポリシー</Link>
        </div>
      </div>
    </footer>
  );
}
