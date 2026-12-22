"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { getFollowersList, getFollowingList, type UserStub } from "@/app/actions/follow";

type Props = {
  profileId: string;
  avatarUrl: string | null;
  displayName: string | null;
  username: string | null;
  bio: string | null;
  photoCount: number;
  followerCount: number;
  followingCount: number;
};

type ModalType = "followers" | "following" | null;

function UserListModal({
  title,
  users,
  loading,
  onClose,
}: {
  title: string;
  users: UserStub[];
  loading: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative z-10 flex w-full max-w-sm flex-col rounded-t-2xl border border-white/10 bg-[#121214] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="text-sm font-semibold text-[#ece8e1]">{title}</h2>
          <button type="button" onClick={onClose} className="text-[#7a756d] transition hover:text-[#ece8e1]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[60vh] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-[#7a756d]" />
            </div>
          ) : users.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#7a756d]">ユーザーがいません</p>
          ) : (
            <ul>
              {users.map((u) => {
                const initial = u.display_name?.[0]?.toUpperCase() ?? "?";
                return (
                  <li key={u.id}>
                    <Link
                      href={`/u/${u.id}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-5 py-3 transition hover:bg-white/5"
                    >
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[#1d1d22]">
                        {u.avatar_url ? (
                          <Image src={u.avatar_url} alt="avatar" fill className="object-cover" sizes="40px" unoptimized />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-sm font-light text-[#7a756d]">
                            {initial}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#ece8e1]">{u.display_name ?? "—"}</p>
                        {u.username && (
                          <p className="truncate text-xs text-[#7a756d]">@{u.username}</p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  onClick,
}: {
  label: string;
  value: number;
  onClick?: () => void;
}) {
  const content = (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-sm font-bold text-[#ece8e1] sm:text-base">{value.toLocaleString()}</span>
      <span className="whitespace-nowrap text-[11px] text-[#7a756d]">{label}</span>
    </div>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="transition hover:opacity-70">
        {content}
      </button>
    );
  }

  return content;
}

export function ProfileHeader({
  profileId,
  avatarUrl,
  displayName,
  username,
  bio,
  photoCount,
  followerCount,
  followingCount,
}: Props) {
  const initial = displayName?.[0]?.toUpperCase() ?? "?";
  const [modal, setModal] = useState<ModalType>(null);
  const [users, setUsers] = useState<UserStub[]>([]);
  const [loading, setLoading] = useState(false);

  async function openModal(type: ModalType) {
    if (!type) return;
    setModal(type);
    setLoading(true);
    setUsers([]);
    const list =
      type === "followers"
        ? await getFollowersList(profileId)
        : await getFollowingList(profileId);
    setUsers(list);
    setLoading(false);
  }

  function closeModal() {
    setModal(null);
    setUsers([]);
  }

  return (
    <>
      {modal && (
        <UserListModal
          title={modal === "followers" ? "フォロワー" : "フォロー中"}
          users={users}
          loading={loading}
          onClose={closeModal}
        />
      )}

      <div className="w-full max-w-sm">
        <div className="flex items-center gap-6 sm:gap-10">
          {/* Avatar */}
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full ring-2 ring-white/10 sm:h-24 sm:w-24">
            {avatarUrl ? (
              <Image src={avatarUrl} alt="avatar" fill className="object-cover" sizes="96px" unoptimized />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#1d1d22] text-2xl font-light text-[#7a756d]">
                {initial}
              </div>
            )}
          </div>

          {/* Right: name + stats */}
          <div className="flex flex-1 flex-col gap-3">
            <div>
              <h1 className="text-base font-semibold leading-tight text-[#ece8e1] sm:text-lg">
                {displayName ?? "—"}
              </h1>
              {username && (
                <p className="text-sm text-[#7a756d]">@{username}</p>
              )}
            </div>

            <div className="flex items-center gap-4 sm:gap-5">
              <Stat label="投稿" value={photoCount} />
              <Stat label="フォロワー" value={followerCount} onClick={() => openModal("followers")} />
              <Stat label="フォロー" value={followingCount} onClick={() => openModal("following")} />
            </div>
          </div>
        </div>

        {/* Bio */}
        {bio?.trim() && (
          <p className="mt-4 text-sm leading-relaxed text-[#ece8e1]">{bio}</p>
        )}
      </div>
    </>
  );
}
