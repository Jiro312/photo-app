"use client";
import Link from "next/link";
import { BarChart3, Home, Search, SquarePlus, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignInButton, SignOutButton, useAuth } from "@clerk/nextjs";
import { LogOut, Palette } from "lucide-react";
import { UploadModal } from "@/components/upload-modal";
import { UpgradeModal } from "@/components/upgrade-modal";
import { getMyPlanInfo } from "@/app/actions/profile";
import { useTheme } from "@/components/theme-provider";

const navLinks = [
  { href: "/", label: "ホーム", labelEn: "HOME", Icon: Home },
  { href: "/portfolio", label: "検索", labelEn: "SEARCH", Icon: Search },
  { href: "/analytics", label: "分析", labelEn: "ANALYZE", Icon: BarChart3 },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const { isSignedIn } = useAuth();
  const [planInfo, setPlanInfo] = useState<{ plan: string; photoCount: number; maxPhotos: number | null } | null>(null);
  const { theme, toggle } = useTheme();
  const isPerimetron = theme === "perimetron";

  useEffect(() => {
    if (isSignedIn) {
      getMyPlanInfo().then((info) => setPlanInfo(info));
    }
  }, [isSignedIn]);

  function handleUploadClick() {
    if (planInfo && planInfo.plan === "free" && planInfo.maxPhotos !== null && planInfo.photoCount >= planInfo.maxPhotos) {
      setIsUpgradeOpen(true);
    } else {
      setIsModalOpen(true);
    }
  }

  const sidebarItem = (isActive: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-3 text-sm w-full transition-colors ${
      isActive ? "font-semibold text-[#ece8e1]" : "text-[#7a756d] hover:bg-white/5 hover:text-[#ece8e1]"
    }`;

  const mobileItem = (isActive: boolean) =>
    `flex items-center justify-center w-12 h-12 ${isActive ? "text-[#ece8e1]" : "text-[#7a756d]"}`;

  return (
    <>
      <UploadModal open={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <UpgradeModal open={isUpgradeOpen} onClose={() => setIsUpgradeOpen(false)} />

      {/* ─────────────────────────────────────────
          PERIMETRON テーマ: 水平ヘッダー
          ───────────────────────────────────────── */}
      {isPerimetron && (
        <header className="fixed inset-x-0 top-0 z-50 flex h-[60px] items-center justify-between border-b border-black/10 bg-white px-6 md:px-10">
          {/* ロゴ */}
          <Link
            href="/"
            className="text-sm font-light tracking-[0.2em] text-black uppercase"
            style={{ fontFamily: "var(--font-geist-sans)" }}
          >
            Ichigo Ichie
          </Link>

          {/* ナビ（デスクトップ） */}
          <nav className="hidden md:flex items-center gap-10" aria-label="メイン">
            {navLinks.map(({ href, labelEn, label }) => (
              <Link
                key={href}
                href={href}
                aria-label={label}
                className={`text-[10px] tracking-[0.25em] uppercase transition-colors ${
                  pathname === href
                    ? "text-black"
                    : "text-black/35 hover:text-black"
                }`}
              >
                {labelEn}
              </Link>
            ))}
            <button
              type="button"
              onClick={handleUploadClick}
              className="text-[10px] tracking-[0.25em] uppercase text-black/35 hover:text-black transition-colors"
            >
              UPLOAD
            </button>
            {isSignedIn ? (
              <>
                <Link
                  href="/profile"
                  className={`text-[10px] tracking-[0.25em] uppercase transition-colors ${
                    pathname === "/profile" ? "text-black" : "text-black/35 hover:text-black"
                  }`}
                >
                  PROFILE
                </Link>
                <SignOutButton>
                  <button type="button" className="text-[10px] tracking-[0.25em] uppercase text-black/35 hover:text-black transition-colors">
                    SIGN OUT
                  </button>
                </SignOutButton>
              </>
            ) : (
              <SignInButton mode="modal">
                <button type="button" className="text-[10px] tracking-[0.25em] uppercase text-black/35 hover:text-black transition-colors">
                  SIGN IN
                </button>
              </SignInButton>
            )}
          </nav>

          {/* モバイル: アイコン群 */}
          <div className="flex md:hidden items-center gap-4">
            {navLinks.map(({ href, label, Icon }) => (
              <Link key={href} href={href} aria-label={label}>
                <Icon
                  className={`h-5 w-5 transition-colors ${pathname === href ? "text-black" : "text-black/35"}`}
                  strokeWidth={1.5}
                />
              </Link>
            ))}
            <button type="button" onClick={handleUploadClick} aria-label="作成">
              <SquarePlus className="h-5 w-5 text-black/35 hover:text-black transition-colors" strokeWidth={1.5} />
            </button>
          </div>

          {/* デモ切替ボタン */}
          <button
            type="button"
            onClick={toggle}
            className="ml-6 hidden md:flex text-[9px] tracking-[0.2em] uppercase border border-black/20 px-3 py-1.5 text-black/40 hover:text-black hover:border-black/50 transition-colors"
          >
            ← ORIGINAL
          </button>
        </header>
      )}

      {/* ─────────────────────────────────────────
          デフォルト テーマ: 既存のサイドバー構成
          ───────────────────────────────────────── */}
      {!isPerimetron && (
        <>
          {/* Mobile: Top header */}
          <header className="fixed inset-x-0 top-0 z-50 flex h-[44px] items-center justify-between border-b border-white/10 bg-[#0a0a0b]/90 backdrop-blur-md px-4 md:hidden">
            <span className="text-2xl text-[#ece8e1]" style={{ fontFamily: "var(--font-dancing)" }}>Ichigo Ichie</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggle}
                className="text-[9px] tracking-[0.15em] uppercase border border-white/20 px-2 py-1 text-[#7a756d] hover:text-[#ece8e1] hover:border-white/40 transition-colors"
              >
                DEMO
              </button>
              <button type="button" onClick={handleUploadClick} aria-label="投稿を作成">
                <SquarePlus className="h-6 w-6 text-[#7a756d]" strokeWidth={1.5} />
              </button>
            </div>
          </header>

          {/* Mobile: Bottom nav */}
          <nav
            className="fixed inset-x-0 bottom-0 z-50 flex h-[49px] items-center justify-around border-t border-white/10 bg-[#0a0a0b]/90 backdrop-blur-md md:hidden"
            aria-label="メイン"
          >
            {navLinks.map(({ href, label, Icon }) => {
              const isActive = pathname === href;
              return (
                <Link key={href} href={href} aria-label={label} className={mobileItem(isActive)}>
                  <Icon className="h-6 w-6" strokeWidth={isActive ? 2.5 : 1.5} fill={isActive ? "black" : "none"} />
                </Link>
              );
            })}
            <button type="button" onClick={handleUploadClick} aria-label="作成" className={mobileItem(false)}>
              <SquarePlus className="h-6 w-6" strokeWidth={1.5} />
            </button>
            {isSignedIn ? (
              <Link href="/profile" aria-label="プロフィール" className={mobileItem(pathname === "/profile")}>
                <UserRound
                  className="h-6 w-6"
                  strokeWidth={pathname === "/profile" ? 2.5 : 1.5}
                  fill={pathname === "/profile" ? "black" : "none"}
                />
              </Link>
            ) : (
              <SignInButton mode="modal">
                <button type="button" aria-label="プロフィール" className={mobileItem(false)}>
                  <UserRound className="h-6 w-6" strokeWidth={1.5} />
                </button>
              </SignInButton>
            )}
          </nav>

          {/* Desktop: Left sidebar */}
          <aside className="group hidden md:fixed md:inset-y-0 md:left-0 md:z-50 md:flex md:w-[72px] md:hover:w-[244px] md:flex-col md:bg-[#0a0a0b] md:px-3 md:py-6 md:overflow-hidden md:transition-[width] md:duration-200">
            <div className="mb-8 px-3 h-9 flex items-center overflow-hidden">
              <Link href="/" className="text-2xl text-[#ece8e1] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150" style={{ fontFamily: "var(--font-dancing)" }}>
                Ichigo Ichie
              </Link>
            </div>
            <nav className="flex flex-col gap-1" aria-label="メイン">
              {navLinks.map(({ href, label, Icon }) => {
                const isActive = pathname === href;
                return (
                  <Link key={href} href={href} className={sidebarItem(isActive)}>
                    <Icon className="h-6 w-6 shrink-0" strokeWidth={isActive ? 2.5 : 1.5} />
                    <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">{label}</span>
                  </Link>
                );
              })}
              <button type="button" onClick={handleUploadClick} className={sidebarItem(false)}>
                <SquarePlus className="h-6 w-6 shrink-0" strokeWidth={1.5} />
                <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">作成</span>
              </button>
              {isSignedIn ? (
                <Link href="/profile" className={sidebarItem(pathname === "/profile")}>
                  <UserRound className="h-6 w-6 shrink-0" strokeWidth={pathname === "/profile" ? 2.5 : 1.5} />
                  <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">プロフィール</span>
                </Link>
              ) : (
                <SignInButton mode="modal">
                  <button type="button" className={sidebarItem(false)}>
                    <UserRound className="h-6 w-6 shrink-0" strokeWidth={1.5} />
                    <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">プロフィール</span>
                  </button>
                </SignInButton>
              )}
            </nav>

            {/* サイドバー下部 */}
            <div className="mt-auto flex flex-col gap-1">
              {isSignedIn && (
                <SignOutButton>
                  <button type="button" className={sidebarItem(false)}>
                    <LogOut className="h-6 w-6 shrink-0" strokeWidth={1.5} />
                    <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">ログアウト</span>
                  </button>
                </SignOutButton>
              )}
              <button type="button" onClick={toggle} className={sidebarItem(false)}>
                <Palette className="h-6 w-6 shrink-0" strokeWidth={1.5} />
                <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">スタイル切替</span>
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
