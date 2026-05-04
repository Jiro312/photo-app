"use server";

import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { insertNotification } from "@/app/actions/notifications";

export type PickedPhoto = {
  id: string;
  imageUrl: string | null;
  title: string | null;
  camera_model: string | null;
  f_number: number | null;
  shutter_speed: string | null;
  iso: number | null;
  focal_length_mm: number | null;
  width: number | null;
  height: number | null;
};

async function getMyProfileId(): Promise<string | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  return (data?.id as string) ?? null;
}

export async function togglePick(
  photoId: string,
): Promise<{ picked: boolean; count: number; error?: string }> {
  const profileId = await getMyProfileId();
  if (!profileId) return { picked: false, count: 0, error: "login_required" };

  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("picks")
    .select("id")
    .eq("user_id", profileId)
    .eq("photo_id", photoId)
    .maybeSingle();

  let picked: boolean;
  if (existing) {
    await supabase.from("picks").delete().eq("id", (existing as { id: string }).id);
    picked = false;
  } else {
    await supabase.from("picks").insert({ user_id: profileId, photo_id: photoId });
    picked = true;
    // notify photo owner
    const { data: photo } = await supabase.from("photos").select("owner_id").eq("id", photoId).maybeSingle();
    if (photo?.owner_id) {
      void insertNotification({ recipientId: photo.owner_id as string, actorId: profileId, type: "pick", photoId });
    }
  }

  const { count } = await supabase
    .from("picks")
    .select("*", { count: "exact", head: true })
    .eq("photo_id", photoId);

  return { picked, count: count ?? 0 };
}

export async function getPickedPhotos(profileId: string): Promise<PickedPhoto[]> {
  const supabase = createAdminClient();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const { data: pickRows } = await supabase
    .from("picks")
    .select("photo_id")
    .eq("user_id", profileId)
    .order("created_at", { ascending: false });

  if (!pickRows?.length) return [];

  const photoIds = (pickRows as { photo_id: string }[]).map((r) => r.photo_id);

  const { data: photos } = await supabase
    .from("photos")
    .select(
      "id, cdn_url, storage_path, title, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height",
    )
    .in("id", photoIds)
    .eq("is_public", true);

  if (!photos?.length) return [];

  const photoMap = new Map((photos as { id: string }[]).map((p) => [p.id, p]));

  return (pickRows as { photo_id: string }[])
    .map((r) => photoMap.get(r.photo_id))
    .filter(Boolean)
    .map((p) => {
      const row = p as {
        id: string;
        cdn_url: string | null;
        storage_path: string | null;
        title: string | null;
        camera_model: string | null;
        f_number: number | null;
        shutter_speed: string | null;
        iso: number | null;
        focal_length_mm: number | null;
        width: number | null;
        height: number | null;
      };
      return {
        id: row.id,
        imageUrl:
          row.cdn_url ??
          (row.storage_path
            ? `${base}/storage/v1/object/public/photos/${row.storage_path}`
            : null),
        title: row.title,
        camera_model: row.camera_model,
        f_number: row.f_number,
        shutter_speed: row.shutter_speed,
        iso: row.iso,
        focal_length_mm: row.focal_length_mm,
        width: row.width,
        height: row.height,
      };
    });
}
