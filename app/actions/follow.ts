"use server";

import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { insertNotification } from "@/app/actions/notifications";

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

export async function getFollowData(followeeId: string): Promise<{
  isFollowing: boolean;
  followerCount: number;
  followingCount: number;
  myProfileId: string | null;
}> {
  const myProfileId = await getMyProfileId();
  const supabase = createAdminClient();

  const [followerResult, followingCountResult, isFollowingResult] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("followee_id", followeeId),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", followeeId),
    myProfileId && myProfileId !== followeeId
      ? supabase.from("follows").select("follower_id").eq("follower_id", myProfileId).eq("followee_id", followeeId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    isFollowing: !!isFollowingResult.data,
    followerCount: followerResult.count ?? 0,
    followingCount: followingCountResult.count ?? 0,
    myProfileId,
  };
}

export async function getFollowStats(profileId: string): Promise<{
  followerCount: number;
  followingCount: number;
}> {
  const supabase = createAdminClient();
  const [followerResult, followingResult] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("followee_id", profileId),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", profileId),
  ]);
  return {
    followerCount: followerResult.count ?? 0,
    followingCount: followingResult.count ?? 0,
  };
}

export type UserStub = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

export async function getFollowersList(profileId: string): Promise<UserStub[]> {
  const supabase = createAdminClient();
  const { data: rows } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("followee_id", profileId);
  if (!rows?.length) return [];
  const ids = (rows as { follower_id: string }[]).map((r) => r.follower_id);
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatar_url")
    .in("id", ids);
  return (data ?? []) as UserStub[];
}

export async function getFollowingList(profileId: string): Promise<UserStub[]> {
  const supabase = createAdminClient();
  const { data: rows } = await supabase
    .from("follows")
    .select("followee_id")
    .eq("follower_id", profileId);
  if (!rows?.length) return [];
  const ids = (rows as { followee_id: string }[]).map((r) => r.followee_id);
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, username, avatar_url")
    .in("id", ids);
  return (data ?? []) as UserStub[];
}

export async function toggleFollow(
  followeeId: string,
): Promise<{ following: boolean; count: number; error?: string }> {
  const profileId = await getMyProfileId();
  if (!profileId) return { following: false, count: 0, error: "login_required" };
  if (profileId === followeeId) return { following: false, count: 0, error: "cannot_follow_self" };

  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("follows")
    .select("follower_id")
    .eq("follower_id", profileId)
    .eq("followee_id", followeeId)
    .maybeSingle();

  let following: boolean;
  if (existing) {
    await supabase.from("follows").delete()
      .eq("follower_id", profileId)
      .eq("followee_id", followeeId);
    following = false;
  } else {
    await supabase.from("follows").insert({ follower_id: profileId, followee_id: followeeId });
    following = true;
    void insertNotification({ recipientId: followeeId, actorId: profileId, type: "follow" });
  }

  const { count } = await supabase
    .from("follows")
    .select("*", { count: "exact", head: true })
    .eq("followee_id", followeeId);

  return { following, count: count ?? 0 };
}
