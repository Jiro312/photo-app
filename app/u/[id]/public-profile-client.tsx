"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { Grid3X3 } from "lucide-react";
import { PhotoLightbox, type LightboxPhoto } from "@/components/photo-lightbox";
import { ProfileCard } from "@/components/profile-card";
import type { PublicProfile, ProfilePhoto } from "@/app/actions/profile";

function exifLabel(p: ProfilePhoto): string {
  return [
    p.shutter_speed,
    p.f_number != null ? `f/${p.f_number}` : null,
    p.iso != null ? `ISO${p.iso}` : null,
    p.focal_length_mm != null ? `${p.focal_length_mm}mm` : null,
  ].filter(Boolean).join("  ");
}

type Props = { profile: PublicProfile; photos: ProfilePhoto[] };

export function PublicProfileClient({ profile, photos }: Props) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const prev  = useCallback(() => setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i)), []);
  const next  = useCallback(() => setLightboxIndex((i) => (i != null && i < photos.length - 1 ? i + 1 : i)), [photos.length]);
  const close = useCallback(() => setLightboxIndex(null), []);

  const lbPhotos: LightboxPhoto[] = photos.map((p) => ({
    id: p.id,
    imageUrl: p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
    title: p.title,
    camera_model: p.camera_model,
    specs: exifLabel(p),
  }));

  return (
    <div className="mx-auto max-w-7xl">
      {/* プロフィールヘッダー */}
      <div className="border-b-2 border-white/10 px-4 py-8 sm:px-8">
        <div className="space-y-5">
          <ProfileCard
            profile={{
              id: profile.id,
              username: profile.username,
              display_name: profile.display_name,
              avatar_url: profile.avatar_url,
              gear: profile.gear,
              plan: profile.plan,
            }}
            photos={photos}
            photoCount={profile.photo_count}
            featuredPhotoUrl={profile.featured_photo_url ?? null}
          />
          {profile.bio && (
            <p className="max-w-xl whitespace-pre-wrap text-sm leading-relaxed text-[#b8b3ab]">
              {profile.bio}
            </p>
          )}
        </div>
      </div>

      {/* タブバー */}
      <div className="flex border-b-2 border-white/10">
        <div className="flex items-center gap-2 border-b-2 border-[#ece8e1] px-6 py-3 text-xs font-medium text-[#ece8e1]">
          <Grid3X3 className="h-3.5 w-3.5" />
          投稿
        </div>
      </div>

      {/* フォトグリッド */}
      {lightboxIndex != null && (
        <PhotoLightbox
          photos={lbPhotos}
          index={lightboxIndex}
          onClose={close}
          onPrev={prev}
          onNext={next}
        />
      )}

      {photos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <Grid3X3 className="h-10 w-10 text-[#7a756d]" strokeWidth={1} />
          <p className="text-sm text-[#7a756d]">まだ投稿がありません</p>
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-4 sm:p-6">
          {photos.map((p, i) => {
            const url = p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null);
            const specs = exifLabel(p);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  className="w-full rounded-xl bg-white p-2 pb-3 text-center shadow-md transition-transform duration-200 hover:scale-[0.98]"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#e8e4df]">
                    {url ? (
                      <Image
                        src={url}
                        alt={p.title ?? "photo"}
                        fill
                        sizes="25vw"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[#aaa]">—</div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-col items-center gap-0.5 px-1">
                    {p.camera_model && (
                      <p className="w-full truncate text-center font-mono text-[9px] font-medium text-[#333]">
                        {p.camera_model}
                      </p>
                    )}
                    {specs && (
                      <p className="w-full truncate text-center font-mono text-[8px] text-[#888] tabular-nums">
                        {specs}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
