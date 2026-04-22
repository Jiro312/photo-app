import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { FeedClient, type FeedPhoto } from "./feed-client";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default async function Page() {
  const supabase = createAdminClient();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  let myProfileId: string | null = null;
  try {
    const { userId } = await auth();
    if (userId) {
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .eq("clerk_user_id", userId)
        .maybeSingle();
      myProfileId = (data?.id as string) ?? null;
    }
  } catch {}

  let photos: FeedPhoto[] = [];
  try {
    const { data, error } = await supabase
      .from("photos")
      .select(
        "id, title, cdn_url, storage_path, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height, owner_id",
      )
      .eq("is_public", true);

    if (error) throw error;
    if (!data?.length) return <FeedClient photos={[]} myProfileId={myProfileId} />;

    // Poster profiles
    const ownerIds = [...new Set((data as { owner_id: string }[]).map((p) => p.owner_id).filter(Boolean))];
    const profileMap = new Map<string, { username: string | null; display_name: string | null; avatar_url: string | null }>();
    if (ownerIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", ownerIds);
      if (profiles) {
        for (const pr of profiles as { id: string; username: string | null; display_name: string | null; avatar_url: string | null }[]) {
          profileMap.set(pr.id, { username: pr.username, display_name: pr.display_name, avatar_url: pr.avatar_url });
        }
      }
    }

    // Pick counts + my picks
    const photoIds = (data as { id: string }[]).map((p) => p.id);
    const pickCounts: Record<string, number> = {};
    const myPickedIds = new Set<string>();

    const { data: pickRows } = await supabase
      .from("picks")
      .select("photo_id, user_id")
      .in("photo_id", photoIds);

    if (pickRows) {
      for (const row of pickRows as { photo_id: string; user_id: string }[]) {
        pickCounts[row.photo_id] = (pickCounts[row.photo_id] ?? 0) + 1;
        if (myProfileId && row.user_id === myProfileId) {
          myPickedIds.add(row.photo_id);
        }
      }
    }

    photos = shuffle((data as {
      id: string;
      title: string | null;
      cdn_url: string | null;
      storage_path: string | null;
      camera_model: string | null;
      f_number: number | null;
      shutter_speed: string | null;
      iso: number | null;
      focal_length_mm: number | null;
      width: number | null;
      height: number | null;
      owner_id: string;
    }[]).map((p) => {
      const profile = profileMap.get(p.owner_id);
      return {
        id: p.id,
        imageUrl: p.cdn_url ?? (p.storage_path ? `${base}/storage/v1/object/public/photos/${p.storage_path}` : null),
        title: p.title,
        camera_model: p.camera_model,
        f_number: p.f_number,
        shutter_speed: p.shutter_speed,
        iso: p.iso,
        focal_length_mm: p.focal_length_mm,
        width: p.width,
        height: p.height,
        posterId: p.owner_id,
        posterName: profile?.display_name ?? profile?.username ?? null,
        posterAvatarUrl: profile?.avatar_url ?? null,
        pickCount: pickCounts[p.id] ?? 0,
        isPicked: myPickedIds.has(p.id),
      };
    }));
  } catch (err) {
    console.error("feed fetch error:", err);
  }

  return <FeedClient photos={photos} myProfileId={myProfileId} />;
}
