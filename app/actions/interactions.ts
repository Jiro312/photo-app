"use server";

import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";

export type PhotoActions = {
  myProfileId: string | null;
  isPicked: boolean;
  pickCount: number;
  isFollowing: boolean;
  commentCount: number;
};

export async function getPhotoActions(
  photoId: string,
  posterId: string | null | undefined,
): Promise<PhotoActions> {
  const { userId } = await auth();
  const supabase = createAdminClient();

  let myProfileId: string | null = null;
  if (userId) {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("clerk_user_id", userId)
      .maybeSingle();
    myProfileId = (data?.id as string) ?? null;
  }

  const canFollow = !!(myProfileId && posterId && posterId !== myProfileId);

  const [pickCountResult, isPickedResult, followResult, commentCountResult] = await Promise.all([
    supabase.from("picks").select("*", { count: "exact", head: true }).eq("photo_id", photoId),
    myProfileId
      ? supabase.from("picks").select("user_id").eq("photo_id", photoId).eq("user_id", myProfileId).maybeSingle()
      : Promise.resolve({ data: null }),
    canFollow
      ? supabase.from("follows").select("follower_id").eq("follower_id", myProfileId!).eq("followee_id", posterId!).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("comments").select("*", { count: "exact", head: true }).eq("photo_id", photoId),
  ]);

  return {
    myProfileId,
    isPicked: !!isPickedResult.data,
    pickCount: pickCountResult.count ?? 0,
    isFollowing: !!followResult.data,
    commentCount: commentCountResult.count ?? 0,
  };
}
