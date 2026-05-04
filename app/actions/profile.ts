"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase-server";
import { uploadToR2, deleteFromR2 } from "@/lib/r2";

export type ProfilePhoto = {
  id: string;
  cdn_url: string | null;
  storage_path: string;
  title: string | null;
  camera_make: string | null;
  camera_model: string | null;
  f_number: number | null;
  shutter_speed: string | null;
  iso: number | null;
  focal_length_mm: number | null;
  shot_at: string | null;
  is_public: boolean;
  created_at: string;
  width: number | null;
  height: number | null;
  sort_order: number | null;
};

export type ProfileRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  gear: string | null;
  plan: string;
  featured_photo_id?: string | null;
  featured_photo_url?: string | null;
};

export async function getMyPlanInfo(): Promise<{ plan: string; photoCount: number; maxPhotos: number | null } | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("profiles")
    .select("plan, max_photos, photos(count)")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!data) return null;
  const photoCount = (data.photos as unknown as { count: number }[])[0]?.count ?? 0;
  return { plan: data.plan, photoCount, maxPhotos: data.max_photos ?? null };
}

export async function getProfile(): Promise<ProfileRow | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio, avatar_url, gear, plan, featured_photo_id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!data) return null;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let featured_photo_url: string | null = null;
  const row = data as typeof data & { featured_photo_id?: string | null };
  if (row.featured_photo_id) {
    const { data: fp } = await supabase
      .from("photos")
      .select("cdn_url, storage_path")
      .eq("id", row.featured_photo_id)
      .maybeSingle();
    if (fp) {
      featured_photo_url = fp.cdn_url ?? (fp.storage_path ? `${base}/storage/v1/object/public/photos/${fp.storage_path}` : null);
    }
  }

  const { featured_photo_id, ...rest } = row;
  return { ...rest, featured_photo_id, featured_photo_url };
}

export async function upsertProfile(
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const display_name = (formData.get("display_name") as string).trim() || null;
  const bio = (formData.get("bio") as string).trim() || null;
  const gear = (formData.get("gear") as string).trim() || null;
  const avatar_url = (formData.get("avatar_url") as string).trim() || null;
  const rawUsername = (formData.get("username") as string).trim().toLowerCase();
  const username = rawUsername || null;

  if (username && !/^[a-z0-9_]{3,20}$/.test(username)) {
    return { error: "ユーザーIDは3〜20文字の英小文字・数字・アンダースコアのみ使用できます" };
  }

  const supabase = createAdminClient();
  const { error } = await supabase.from("profiles").upsert(
    { clerk_user_id: userId, display_name, bio, gear, username, ...(avatar_url ? { avatar_url } : {}) },
    { onConflict: "clerk_user_id" },
  );

  if (error) return { error: error.message };

  revalidatePath("/profile");
  return {};
}

export async function uploadAvatar(formData: FormData): Promise<{ url?: string; error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const file = formData.get("avatar") as File | null;
  if (!file || file.size === 0) return { error: "ファイルが選択されていません" };

  const ext = file.name.split(".").pop() ?? "jpg";
  const key = `avatars/${userId}/avatar.${ext}`;
  const bytes = await file.arrayBuffer();

  let url: string;
  try {
    url = await uploadToR2(key, bytes, file.type);
  } catch (e) {
    return { error: `R2アップロードエラー: ${e instanceof Error ? e.message : String(e)}` };
  }

  return { url: `${url}?t=${Date.now()}` };
}

export type PublicProfile = ProfileRow & { photo_count: number };

export async function getPublicProfile(
  profileId: string,
): Promise<{ profile: PublicProfile; photos: ProfilePhoto[] } | null> {
  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio, avatar_url, gear, plan, featured_photo_id")
    .eq("id", profileId)
    .maybeSingle();

  if (!profile) return null;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let featured_photo_url: string | null = null;
  const profileRow = profile as typeof profile & { featured_photo_id?: string | null };
  if (profileRow.featured_photo_id) {
    const { data: fp } = await supabase
      .from("photos")
      .select("cdn_url, storage_path")
      .eq("id", profileRow.featured_photo_id)
      .maybeSingle();
    if (fp) {
      featured_photo_url = fp.cdn_url ?? (fp.storage_path ? `${base}/storage/v1/object/public/photos/${fp.storage_path}` : null);
    }
  }

  const { data: photos } = await supabase
    .from("photos")
    .select("id, cdn_url, storage_path, title, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, shot_at, is_public, created_at, width, height")
    .eq("owner_id", profileId)
    .eq("is_public", true)
    .order("created_at", { ascending: false });

  const photoList = (photos ?? []) as ProfilePhoto[];

  return {
    profile: { ...profileRow, featured_photo_url, photo_count: photoList.length },
    photos: photoList,
  };
}

export async function updateFeaturedPhoto(photoId: string | null): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("profiles")
    .update({ featured_photo_id: photoId })
    .eq("clerk_user_id", userId);

  if (error) return { error: error.message };
  revalidatePath("/profile");
  return {};
}

export async function deletePhoto(photoId: string): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (!profile) return { error: "プロフィールが見つかりません" };

  const { data: photo } = await supabase
    .from("photos")
    .select("storage_path")
    .eq("id", photoId)
    .eq("owner_id", profile.id)
    .maybeSingle();
  if (!photo) return { error: "写真が見つかりません" };

  await deleteFromR2(photo.storage_path);

  const { error } = await supabase.from("photos").delete().eq("id", photoId);
  if (error) return { error: error.message };

  revalidatePath("/profile");
  revalidatePath("/");
  revalidatePath("/portfolio");
  return {};
}

export async function deletePhotos(photoIds: string[]): Promise<{ error?: string }> {
  if (!photoIds.length) return {};
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (!profile) return { error: "プロフィールが見つかりません" };

  const { data: photos } = await supabase
    .from("photos")
    .select("id, storage_path")
    .in("id", photoIds)
    .eq("owner_id", profile.id);
  if (!photos?.length) return { error: "写真が見つかりません" };

  await Promise.all(photos.map((p: { storage_path: string }) => deleteFromR2(p.storage_path)));

  const { error } = await supabase
    .from("photos")
    .delete()
    .in("id", photos.map((p: { id: string }) => p.id));
  if (error) return { error: error.message };

  revalidatePath("/profile");
  revalidatePath("/");
  revalidatePath("/portfolio");
  return {};
}

export async function updatePhotoMeta(
  photoId: string,
  formData: FormData,
): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (!profile) return { error: "プロフィールが見つかりません" };

  const { data: existing } = await supabase
    .from("photos")
    .select("id")
    .eq("id", photoId)
    .eq("owner_id", profile.id)
    .maybeSingle();
  if (!existing) return { error: "写真が見つかりません" };

  const title = (formData.get("title") as string).trim() || null;
  const camera_model = (formData.get("camera_model") as string).trim() || null;
  const shutter_speed = (formData.get("shutter_speed") as string).trim() || null;
  const fStr = (formData.get("f_number") as string).trim();
  const f_number = fStr ? parseFloat(fStr) || null : null;
  const isoStr = (formData.get("iso") as string).trim();
  const iso = isoStr ? parseInt(isoStr, 10) || null : null;
  const flStr = (formData.get("focal_length_mm") as string).trim();
  const focal_length_mm = flStr ? parseInt(flStr, 10) || null : null;

  const { error } = await supabase
    .from("photos")
    .update({ title, camera_model, shutter_speed, f_number, iso, focal_length_mm })
    .eq("id", photoId);

  if (error) return { error: error.message };

  revalidatePath("/profile");
  return {};
}

export async function togglePhotoVisibility(
  photoId: string,
  isPublic: boolean,
): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (!profile) return { error: "プロフィールが見つかりません" };

  const { error } = await supabase
    .from("photos")
    .update({ is_public: isPublic })
    .eq("id", photoId)
    .eq("owner_id", profile.id);

  if (error) return { error: error.message };

  revalidatePath("/profile");
  revalidatePath("/");
  revalidatePath("/portfolio");
  return {};
}

export async function updatePhotoOrder(ids: string[]): Promise<{ error?: string }> {
  const { userId } = await auth();
  if (!userId) return { error: "ログインが必要です" };

  const supabase = createAdminClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (!profile) return { error: "プロフィールが見つかりません" };

  const updates = ids.map((id, i) =>
    supabase.from("photos").update({ sort_order: i }).eq("id", id).eq("owner_id", profile.id),
  );
  await Promise.all(updates);

  revalidatePath("/profile");
  revalidatePath("/");
  return {};
}

export async function getMyPhotos(): Promise<ProfilePhoto[]> {
  const { userId } = await auth();
  if (!userId) return [];

  const supabase = createAdminClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!profile) return [];

  const { data } = await supabase
    .from("photos")
    .select("id, cdn_url, storage_path, title, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, shot_at, is_public, created_at, width, height, sort_order")
    .eq("owner_id", profile.id)
    .order("sort_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  return (data ?? []) as ProfilePhoto[];
}
