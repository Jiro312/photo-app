import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { FeedClient, type FeedPhoto } from "./feed-client";

export const unstable_instant = { prefetch: "static" };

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

  // photos と auth を並列取得
  const [{ userId }, photosResult] = await Promise.all([
    auth(),
    supabase
      .from("photos")
      .select(
        "id, title, cdn_url, storage_path, camera_model, f_number, shutter_speed, iso, focal_length_mm, width, height, owner_id",
      )
      .eq("is_public", true),
  ]);

  const data = photosResult.data;
  if (!data?.length) return <FeedClient photos={[]} myProfileId={null} />;

  const ownerIds = [...new Set((data as { owner_id: string }[]).map((p) => p.owner_id).filter(Boolean))];
  const photoIds = (data as { id: string }[]).map((p) => p.id);

  // myProfileId の取得 / 投稿者プロフィール / picks を並列取得
  const [myProfileResult, profilesResult, picksResult, commentsResult] = await Promise.all([
    userId
      ? supabase.from("profiles").select("id").eq("clerk_user_id", userId).maybeSingle()
      : Promise.resolve(null),
    ownerIds.length > 0
      ? supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .in("id", ownerIds)
      : Promise.resolve({ data: [] }),
    supabase.from("picks").select("photo_id, user_id").in("photo_id", photoIds),
    supabase.from("comments").select("photo_id").in("photo_id", photoIds),
  ]);

  const myProfileId =
    myProfileResult && "data" in myProfileResult
      ? ((myProfileResult.data as { id: string } | null)?.id ?? null)
      : null;

  // 自分がフォローしている投稿者IDを取得
  const followedIds = new Set<string>();
  if (myProfileId && ownerIds.length > 0) {
    const { data: followRows } = await supabase
      .from("follows")
      .select("followee_id")
      .eq("follower_id", myProfileId)
      .in("followee_id", ownerIds);
    for (const row of (followRows ?? []) as { followee_id: string }[]) {
      followedIds.add(row.followee_id);
    }
  }

  const profileMap = new Map<
    string,
    { username: string | null; display_name: string | null; avatar_url: string | null }
  >();
  const profilesData =
    profilesResult && "data" in profilesResult ? profilesResult.data : null;
  if (profilesData) {
    for (const pr of profilesData as {
      id: string;
      username: string | null;
      display_name: string | null;
      avatar_url: string | null;
    }[]) {
      profileMap.set(pr.id, {
        username: pr.username,
        display_name: pr.display_name,
        avatar_url: pr.avatar_url,
      });
    }
  }

  const pickCounts: Record<string, number> = {};
  const myPickedIds = new Set<string>();
  const pickRows =
    picksResult && "data" in picksResult ? picksResult.data : null;
  if (pickRows) {
    for (const row of pickRows as { photo_id: string; user_id: string }[]) {
      pickCounts[row.photo_id] = (pickCounts[row.photo_id] ?? 0) + 1;
      if (myProfileId && row.user_id === myProfileId) {
        myPickedIds.add(row.photo_id);
      }
    }
  }

  const commentCounts: Record<string, number> = {};
  const commentRows =
    commentsResult && "data" in commentsResult ? commentsResult.data : null;
  if (commentRows) {
    for (const row of commentRows as { photo_id: string }[]) {
      commentCounts[row.photo_id] = (commentCounts[row.photo_id] ?? 0) + 1;
    }
  }

  const photos: FeedPhoto[] = shuffle(
    (
      data as {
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
      }[]
    ).map((p) => {
      const profile = profileMap.get(p.owner_id);
      return {
        id: p.id,
        imageUrl:
          p.cdn_url ??
          (p.storage_path
            ? `${base}/storage/v1/object/public/photos/${p.storage_path}`
            : null),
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
        isFollowing: followedIds.has(p.owner_id),
        commentCount: commentCounts[p.id] ?? 0,
      };
    }),
  );

  return <FeedClient photos={photos} myProfileId={myProfileId} />;
}
