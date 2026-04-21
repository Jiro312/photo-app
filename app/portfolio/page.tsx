import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase-server";
import { SearchClient, type SearchPhoto } from "./search-client";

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

  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from("photos")
      .select("id, title, cdn_url, storage_path, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height")
      .eq("is_public", true);

    if (data) {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
      photos = shuffle(data.map((p) => ({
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
      })));
    }
  } catch {
    // Supabase 未設定の場合は空配列
  }

  return <SearchClient photos={photos} />;
}
