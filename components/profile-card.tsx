import Image from "next/image";
import { computeDna, type PhotoForDna } from "@/lib/shooting-dna";

type Photo = PhotoForDna & { camera_model?: string | null };

type Profile = {
  id?: string;
  username?: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  gear: string | null;
  plan: string;
};

function topCamera(photos: Photo[]): string | null {
  const counts: Record<string, number> = {};
  for (const p of photos) {
    if (p.camera_model) counts[p.camera_model] = (counts[p.camera_model] ?? 0) + 1;
  }
  return Object.entries(counts).sort(([, a], [, b]) => b - a)[0]?.[0] ?? null;
}

function userId(id: string): string {
  return "#IC-" + id.replace(/-/g, "").slice(0, 6).toUpperCase();
}

type Props = {
  profile: Profile;
  photos: Photo[];
  photoCount: number;
  followerCount?: number;
  featuredPhotoUrl?: string | null;
};

export function ProfileCard({ profile, photos, photoCount, followerCount, featuredPhotoUrl }: Props) {
  const initial = profile.display_name?.[0]?.toUpperCase() ?? "?";
  const dna     = computeDna(photos);
  const camera  = topCamera(photos);
  const handle  = profile.username ? `@${profile.username}` : (profile.id ? userId(profile.id) : "#IC-??????");
  const bio     = profile.bio?.trim() || null;

  return (
    <div
      className="relative w-full max-w-2xl overflow-hidden rounded-2xl"
      style={{
        aspectRatio: "1.618",
        background: "linear-gradient(145deg, #1d1d22 0%, #131316 60%, #0e0e11 100%)",
        boxShadow:
          "0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.07), inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      {/* 斜めウォーターマーク */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(55deg, #d4b16a 0px, #d4b16a 1px, transparent 1px, transparent 28px)",
        }}
      />

      {/* シマーアニメーション */}
      <div
        className="animate-card-shimmer pointer-events-none absolute inset-0"
        style={{
          background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.04) 50%, transparent 100%)",
          width: "60%",
        }}
      />

      {/* メインコンテンツ */}
      <div className="absolute inset-x-0 flex gap-3 px-[5%]" style={{ top: 0, bottom: 44, paddingTop: "5%", paddingBottom: "3%" }}>

        {/* 左カラム */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* ヘッダー行 */}
          <div className="mb-[4%] flex items-center justify-between gap-2">
            <span
              className="text-[9px] font-bold uppercase tracking-[0.2em] sm:text-[10px]"
              style={{ color: "rgba(212,177,106,0.6)" }}
            >
              Photography Card
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[8px] font-bold uppercase tracking-widest sm:px-2.5 sm:text-[9px]"
              style={{
                background: "rgba(212,177,106,0.1)",
                border: "1px solid rgba(212,177,106,0.25)",
                color: "rgba(212,177,106,0.8)",
              }}
            >
              {profile.plan}
            </span>
          </div>

          {/* アバター + 名前・紹介 */}
          <div className="flex items-start gap-[4%]">
            {/* 円形アバター — カード幅の約22% */}
            <div
              className="relative aspect-square w-[22%] shrink-0 overflow-hidden rounded-full"
              style={{
                border: "2px solid rgba(212,177,106,0.4)",
                boxShadow: "0 0 20px rgba(212,177,106,0.18)",
              }}
            >
              {profile.avatar_url ? (
                <Image
                  src={profile.avatar_url}
                  alt="avatar"
                  fill
                  className="object-cover"
                  sizes="(min-width:672px) 148px, 22vw"
                  unoptimized
                />
              ) : (
                <div
                  className="flex h-full w-full items-center justify-center text-2xl font-light sm:text-3xl"
                  style={{ color: "rgba(212,177,106,0.5)", background: "rgba(212,177,106,0.05)" }}
                >
                  {initial}
                </div>
              )}
            </div>

            {/* 名前 + 自己紹介 */}
            <div className="min-w-0 flex-1 pt-0.5">
              <h1 className="truncate text-base font-bold leading-tight tracking-tight text-[#f0ece8] sm:text-xl">
                {profile.display_name ?? "—"}
              </h1>
              {bio && (
                <p
                  className="mt-1 text-[10px] leading-relaxed text-[#8a8580] sm:mt-1.5 sm:text-xs"
                  style={{
                    display: "-webkit-box",
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {bio}
                </p>
              )}
            </div>
          </div>

          {/* セパレーター */}
          <div
            className="my-[3%] h-px w-full shrink-0"
            style={{ background: "linear-gradient(90deg, rgba(212,177,106,0.3), transparent)" }}
          />

          {/* フィールドグリッド */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            <Field label="Posts" value={String(photoCount)} />
            {followerCount !== undefined && (
              <Field label="Followers" value={String(followerCount)} />
            )}
            {(profile.gear || camera) && (
              <Field label="Gear" value={profile.gear ?? camera!} />
            )}
          </div>

          {/* 撮影DNA バッジ */}
          {dna.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-1 pt-2 sm:gap-1.5">
              {dna.map((tag) => (
                <span
                  key={tag.key}
                  title={tag.description}
                  className="inline-flex items-center gap-1 rounded-full text-[9px] font-medium sm:text-[11px]"
                  style={{
                    padding: "2px 7px",
                    background: "rgba(212,177,106,0.08)",
                    border: "1px solid rgba(212,177,106,0.22)",
                    color: "#d4b16a",
                  }}
                >
                  <span>{tag.emoji}</span>
                  <span>{tag.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 右カラム：フィーチャー写真（ポラロイド風）— カード幅の約24% */}
        <div className="flex w-[24%] shrink-0 flex-col items-center justify-center">
          <div
            className="w-full bg-white"
            style={{
              padding: "4% 4% 14%",
              transform: "rotate(2deg)",
              boxShadow: "0 8px 24px rgba(0,0,0,0.5), 0 2px 6px rgba(0,0,0,0.3)",
            }}
          >
            <div
              className="relative w-full overflow-hidden bg-[#e8e4df]"
              style={{ aspectRatio: "3/4" }}
            >
              {featuredPhotoUrl ? (
                <Image
                  src={featuredPhotoUrl}
                  alt="featured"
                  fill
                  className="object-cover"
                  sizes="(min-width:672px) 161px, 24vw"
                  unoptimized
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center" style={{ color: "#ccc" }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                    <circle cx="12" cy="13" r="4"/>
                  </svg>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* フッター：ハンドル + ブランド */}
      <div
        className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-[5%]"
        style={{
          height: 44,
          borderTop: "1px solid rgba(255,255,255,0.05)",
          background: "rgba(0,0,0,0.15)",
        }}
      >
        <p className="font-mono text-[10px] font-medium tracking-wider sm:text-[11px]" style={{ color: "rgba(212,177,106,0.5)" }}>
          {handle}
        </p>
        <p className="font-mono text-[8px] uppercase tracking-widest text-white/20 sm:text-[9px]">
          P1cks
        </p>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[8px] font-medium uppercase tracking-widest text-[#5c5852] sm:text-[9px]">{label}</p>
      <p className="truncate font-mono text-[12px] font-semibold text-[#ccc8c0] sm:text-sm">{value}</p>
    </div>
  );
}
