import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { HomePageClient, type Photo } from "./home-page-client";

export default async function Page() {
  let photos: Photo[] = [];

  try {
    const { userId } = await auth();
    if (!userId) return <HomePageClient photos={[]} />;

    const supabase = createAdminClient();

    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("clerk_user_id", userId)
      .maybeSingle();

    if (!profile) return <HomePageClient photos={[]} />;

    const { data } = await supabase
      .from("photos")
      .select("id, title, cdn_url, storage_path, gps_lat, gps_lng, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height")
      .eq("owner_id", profile.id)
      .order("created_at", { ascending: false });

    if (data) {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
      photos = data.map((p) => ({
        id: p.id as string,
        title: p.title as string | null,
        imageUrl:
          (p.cdn_url as string | null) ??
          (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
        gps_lat: p.gps_lat as number | null,
        gps_lng: p.gps_lng as number | null,
        camera_make: p.camera_make as string | null,
        camera_model: p.camera_model as string | null,
        f_number: p.f_number as number | null,
        shutter_speed: p.shutter_speed as string | null,
        iso: p.iso as number | null,
        focal_length_mm: p.focal_length_mm as number | null,
        width: p.width as number | null,
        height: p.height as number | null,
      }));
    }
  } catch {
    // Supabase 未設定またはテーブル未作成の場合は空配列のまま
  }

  return <HomePageClient photos={photos} />;
}
