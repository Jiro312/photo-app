"use client";
import Link from "next/link";
import { BarChart3, Bell, Home, LogOut, Search, SquarePlus, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignInButton, SignOutButton, useAuth, useClerk } from "@clerk/nextjs";
import { UploadModal } from "@/components/upload-modal";
import { UpgradeModal } from "@/components/upgrade-modal";
import { NotificationsPanel } from "@/components/notifications-panel";
import { getMyPlanInfo } from "@/app/actions/profile";
import { getUnreadCount } from "@/app/actions/notifications";

const navLinks = [
  { href: "/", label: "ホーム", labelEn: "HOME", Icon: Home },
  { href: "/portfolio", label: "検索", labelEn: "SEARCH", Icon: Search },
  { href: "/analytics", label: "分析", labelEn: "ANALYZE", Icon: BarChart3 },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { isSignedIn } = useAuth();
  const { openSignIn } = useClerk();
  const [planInfo, setPlanInfo] = useState<{ plan: string; photoCount: number; maxPhotos: number | null } | null>(null);

  useEffect(() => {
    if (isSignedIn) {
      getMyPlanInfo().then((info) => setPlanInfo(info));
      getUnreadCount().then(setUnreadCount);
    } else {
      setUnreadCount(0);
    }
  }, [isSignedIn]);

  function openNotifications() {
    setShowNotifications(true);
    setUnreadCount(0);
  }

  function handleUploadClick() {
    if (!isSignedIn) {
      openSignIn();
      return;
    }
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
      {showNotifications && <NotificationsPanel onClose={() => setShowNotifications(false)} />}

      {/* Mobile: Top header */}
      <header
        className="fixed inset-x-0 top-0 z-50 flex items-end justify-between border-b border-white/10 bg-[#0a0a0b]/90 backdrop-blur-md px-4 md:hidden"
        style={{ paddingTop: "env(safe-area-inset-top)", height: "calc(44px + env(safe-area-inset-top))" }}
      >
        <span className="pb-2 text-2xl text-[#ece8e1]" style={{ fontFamily: "var(--font-ultra)" }}>P1cks</span>
        {isSignedIn && (
          <button
            type="button"
            onClick={openNotifications}
            aria-label="通知"
            className="relative pb-2 text-[#7a756d] transition hover:text-[#ece8e1]"
          >
            <Bell className="h-5 w-5" strokeWidth={1.5} />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        )}
      </header>

      {/* Mobile: Bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-around border-t border-white/10 bg-[#0a0a0b]/90 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)", height: "calc(49px + env(safe-area-inset-bottom))" }}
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
          <Link href="/" className="text-2xl text-[#ece8e1] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150" style={{ fontFamily: "var(--font-ultra)" }}>
            P1cks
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
            <button type="button" onClick={openNotifications} className={sidebarItem(false)}>
              <span className="relative shrink-0">
                <Bell className="h-6 w-6" strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">通知</span>
            </button>
          )}
          {isSignedIn && (
            <SignOutButton>
              <button type="button" className={sidebarItem(false)}>
                <LogOut className="h-6 w-6 shrink-0" strokeWidth={1.5} />
                <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150">ログアウト</span>
              </button>
            </SignOutButton>
          )}
        </div>
      </aside>
    </>
  );
}
