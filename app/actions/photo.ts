"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase-server";

function parseFloat_(s: string | null | undefined): number | null {
  if (!s) return null;
  const n = parseFloat(s.replace(/[^0-9.]/g, ""));
  return isFinite(n) ? n : null;
}

function parseInt_(s: string | null | undefined): number | null {
  if (!s) return null;
  const n = parseInt(s.replace(/[^0-9]/g, ""), 10);
  return isFinite(n) ? n : null;
}

export async function uploadPhoto(
  formData: FormData,
): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) return { error: "ファイルが選択されていません" };

  const supabase = createAdminClient();

  // プロフィールを取得または作成して owner_id を確定
  let { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!profile) {
    const { data: created, error: createError } = await supabase
      .from("profiles")
      .insert({ clerk_user_id: userId })
      .select("id")
      .single();
    if (createError || !created) return { error: createError?.message ?? "プロフィール作成に失敗しました" };
    profile = created;
  }

  // Storage にアップロード（photos バケット）
  const mimeType = (formData.get("mimeType") as string | null) || "image/webp";
  const ext = mimeType === "image/jpeg" ? "jpg" : "webp";
  const path = `${userId}/${Date.now()}.${ext}`;
  const bytes = await file.arrayBuffer();
  const { error: storageError } = await supabase.storage
    .from("photos")
    .upload(path, bytes, { contentType: mimeType, upsert: false });

  if (storageError) return { error: storageError.message };

  const { data: publicData } = supabase.storage.from("photos").getPublicUrl(path);

  // photos テーブルにレコード挿入
  const gpsLat = parseFloat_(formData.get("gpsLat") as string);
  const gpsLng = parseFloat_(formData.get("gpsLng") as string);
  const shotAtRaw = formData.get("shotAt") as string | null;
  const shot_at = shotAtRaw ? new Date(shotAtRaw).toISOString() : null;

  const { error: insertError } = await supabase.from("photos").insert({
    owner_id: profile.id,
    title: (formData.get("title") as string).trim() || null,
    description: (formData.get("description") as string).trim() || null,
    storage_path: path,
    cdn_url: publicData.publicUrl,
    camera_make: (formData.get("make") as string).trim() || null,
    camera_model: (formData.get("model") as string).trim() || null,
    f_number: parseFloat_((formData.get("fNumber") as string).replace("f/", "")),
    shutter_speed: (formData.get("shutter") as string).trim() || null,
    iso: parseInt_(formData.get("iso") as string),
    focal_length_mm: parseInt_(formData.get("focalLength") as string),
    shot_at,
    gps_lat: gpsLat,
    gps_lng: gpsLng,
    width:  parseInt_(formData.get("width")  as string),
    height: parseInt_(formData.get("height") as string),
  });

  if (insertError) {
    const msg = insertError.message;
    if (msg.includes("FREE_QUOTA_EXCEEDED")) {
      const match = msg.match(/max (\d+) photos/);
      const limit = match ? match[1] : "上限";
      return { error: `無料プランの上限（${limit}枚）に達しています。Proプランへのアップグレードが必要です。` };
    }
    return { error: msg };
  }

  revalidatePath("/");
  return {};
}
