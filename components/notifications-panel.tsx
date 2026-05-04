"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bell, Heart, MessageCircle, UserPlus, X } from "lucide-react";
import { getNotifications, markAllRead, type AppNotification } from "@/app/actions/notifications";

function NotifAvatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    return <Image src={avatarUrl} alt={name} width={36} height={36} className="rounded-full object-cover" unoptimized />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1d1d22] text-xs text-[#7a756d]">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

const TYPE_ICON: Record<AppNotification["type"], React.ReactNode> = {
  pick: <Heart className="h-3.5 w-3.5 text-red-400" fill="currentColor" />,
  comment: <MessageCircle className="h-3.5 w-3.5 text-blue-400" />,
  follow: <UserPlus className="h-3.5 w-3.5 text-[#d4b16a]" />,
};

const TYPE_TEXT: Record<AppNotification["type"], string> = {
  pick: "があなたの写真をPickしました",
  comment: "がコメントしました",
  follow: "があなたをフォローしました",
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "たった今";
  if (m < 60) return `${m}分前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}時間前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}日前`;
  return new Date(dateStr).toLocaleDateString("ja-JP");
}

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getNotifications().then((list) => {
      setNotifications(list);
      setLoading(false);
    });
    void markAllRead();
  }, []);

  return (
    <div className="fixed inset-0 z-[300]" onClick={onClose}>
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/50" />

      {/* panel */}
      <div
        className="notif-panel absolute right-0 top-0 bottom-0 flex w-80 flex-col border-l border-white/10 bg-[#121214] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#7a756d]" />
            <h2 className="text-sm font-semibold text-[#ece8e1]">通知</h2>
          </div>
          <button type="button" onClick={onClose} className="text-[#7a756d] transition hover:text-[#ece8e1]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/10 border-t-[#7a756d]" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <Bell className="h-8 w-8 text-[#7a756d]" strokeWidth={1} />
              <p className="text-sm text-[#7a756d]">通知はありません</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {notifications.map((n) => {
                const actorName = n.actor.display_name ?? n.actor.username ?? "ユーザー";
                return (
                  <div
                    key={n.id}
                    className={`flex items-center gap-3 px-4 py-3 ${!n.read_at ? "bg-white/[0.03]" : ""}`}
                  >
                    <Link href={`/u/${n.actor.id}`} onClick={onClose} className="shrink-0">
                      <NotifAvatar name={actorName} avatarUrl={n.actor.avatar_url} />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#ece8e1]">
                        <Link
                          href={`/u/${n.actor.id}`}
                          onClick={onClose}
                          className="font-semibold hover:underline"
                        >
                          {actorName}
                        </Link>
                        {TYPE_TEXT[n.type]}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#7a756d]">{timeAgo(n.created_at)}</p>
                    </div>
                    {n.photo_thumb && (
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-[#1d1d22]">
                        <Image src={n.photo_thumb} alt="" fill className="object-cover" sizes="40px" />
                      </div>
                    )}
                    <div className="shrink-0">{TYPE_ICON[n.type]}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
