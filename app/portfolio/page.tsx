import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase-server";
import { SearchClient, type SearchPhoto, type SearchUser } from "./search-client";

export const metadata: Metadata = {
  title: "検索",
  description: "カメラ機種・シャッタースピード・ISO など EXIF 情報で写真を絞り込み検索。",
};

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default async function PortfolioPage() {
  let photos: SearchPhoto[] = [];
  let users: SearchUser[] = [];

  try {
    const supabase = createAdminClient();
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

    const { data, error } = await supabase
      .from("photos")
      .select("id, title, cdn_url, storage_path, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height, owner_id")
      .eq("is_public", true);

    if (error) throw error;

    if (data) {
      // owner_id 一覧でプロフィールを一括取得
      const ownerIds = [...new Set(data.map((p) => p.owner_id as string).filter(Boolean))];
      const profileMap = new Map<string, { username: string | null; display_name: string | null; avatar_url: string | null }>();

      if (ownerIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", ownerIds);
        if (profiles) {
          for (const pr of profiles) {
            profileMap.set(pr.id as string, { username: pr.username as string | null, display_name: pr.display_name as string | null, avatar_url: pr.avatar_url as string | null });
          }
        }
      }

      // photo count per owner (from public photos already fetched)
      const photoCountMap = new Map<string, number>();
      for (const p of data) {
        const id = p.owner_id as string;
        photoCountMap.set(id, (photoCountMap.get(id) ?? 0) + 1);
      }

      photos = shuffle(data.map((p) => {
        const ownerId = p.owner_id as string;
        const profile = profileMap.get(ownerId) ?? null;
        return {
          id: p.id as string,
          title: p.title as string | null,
          imageUrl:
            (p.cdn_url as string | null) ??
            (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
          camera_make: p.camera_make as string | null,
          camera_model: p.camera_model as string | null,
          f_number: p.f_number as number | null,
          shutter_speed: p.shutter_speed as string | null,
          iso: p.iso as number | null,
          focal_length_mm: p.focal_length_mm as number | null,
          width: p.width as number | null,
          height: p.height as number | null,
          posterName: profile?.display_name ?? profile?.username ?? null,
          posterAvatarUrl: profile?.avatar_url ?? null,
          posterId: ownerId,
        };
      }));

      // build user list from the profiles we already have
      users = [...profileMap.entries()].map(([id, pr]) => ({
        id,
        display_name: pr.display_name,
        username: pr.username,
        avatar_url: pr.avatar_url,
        photoCount: photoCountMap.get(id) ?? 0,
      }));
    }
  } catch (err) {
    console.error("portfolio fetch error:", err);
  }

  return <SearchClient photos={photos} users={users} />;
}
