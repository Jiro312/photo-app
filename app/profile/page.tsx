import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const unstable_instant = { prefetch: "static" };
import { createAdminClient } from "@/lib/supabase-server";
import { getPickedPhotos } from "@/app/actions/pick";
import { getFollowStats } from "@/app/actions/follow";
import type { ProfileRow, ProfilePhoto } from "@/app/actions/profile";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = {
  title: "プロフィール",
  description: "プロフィールの編集と表示",
};

export default async function ProfilePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const supabase = createAdminClient();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  // profiles を1回だけクエリ
  const { data: profileRow } = await supabase
    .from("profiles")
    .select("id, username, display_name, bio, avatar_url, gear, plan, featured_photo_id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!profileRow) {
    return <ProfileForm profile={null} photos={[]} pickedPhotos={[]} followerCount={0} followingCount={0} />;
  }

  const pr = profileRow as {
    id: string;
    username: string | null;
    display_name: string | null;
    bio: string | null;
    avatar_url: string | null;
    gear: string | null;
    plan: string;
    featured_photo_id: string | null;
  };

  // photos / picks / featured_photo を並列取得
  const [photosResult, pickedPhotos, featuredResult, followStats] = await Promise.all([
    supabase
      .from("photos")
      .select(
        "id, cdn_url, storage_path, title, camera_make, camera_model, f_number, shutter_speed, iso, focal_length_mm, shot_at, is_public, created_at, width, height, sort_order",
      )
      .eq("owner_id", pr.id)
      .order("sort_order", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    getPickedPhotos(pr.id),
    pr.featured_photo_id
      ? supabase
          .from("photos")
          .select("cdn_url, storage_path")
          .eq("id", pr.featured_photo_id)
          .maybeSingle()
      : Promise.resolve(null),
    getFollowStats(pr.id),
  ]);

  const photos = (photosResult.data ?? []) as ProfilePhoto[];

  let featured_photo_url: string | null = null;
  const fp = featuredResult && "data" in featuredResult ? featuredResult.data : null;
  if (fp) {
    const f = fp as { cdn_url: string | null; storage_path: string | null };
    featured_photo_url =
      f.cdn_url ??
      (f.storage_path ? `${base}/storage/v1/object/public/photos/${f.storage_path}` : null);
  }

  const profile: ProfileRow = {
    id: pr.id,
    username: pr.username,
    display_name: pr.display_name,
    bio: pr.bio,
    avatar_url: pr.avatar_url,
    gear: pr.gear,
    plan: pr.plan,
    featured_photo_id: pr.featured_photo_id,
    featured_photo_url,
  };

  return <ProfileForm profile={profile} photos={photos} pickedPhotos={pickedPhotos} followerCount={followStats.followerCount} followingCount={followStats.followingCount} />;
}
