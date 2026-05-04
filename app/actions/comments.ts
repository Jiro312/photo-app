"use server";

import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";
import { insertNotification } from "@/app/actions/notifications";

export type Comment = {
  id: string;
  body: string;
  created_at: string;
  author: {
    id: string;
    display_name: string | null;
    username: string | null;
    avatar_url: string | null;
  };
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

export async function getComments(photoId: string): Promise<Comment[]> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("comments")
    .select("id, body, created_at, author:profiles!author_id(id, display_name, username, avatar_url)")
    .eq("photo_id", photoId)
    .order("created_at", { ascending: true });

  if (!data) return [];
  return (data as unknown as Comment[]);
}

export async function addComment(
  photoId: string,
  body: string,
): Promise<{ comment?: Comment; error?: string }> {
  const profileId = await getMyProfileId();
  if (!profileId) return { error: "login_required" };

  const trimmed = body.trim();
  if (!trimmed || trimmed.length > 500) return { error: "invalid_body" };

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("comments")
    .insert({ photo_id: photoId, author_id: profileId, body: trimmed })
    .select("id, body, created_at, author:profiles!author_id(id, display_name, username, avatar_url)")
    .single();

  if (error || !data) return { error: error?.message ?? "unknown" };

  // notify photo owner
  const { data: photo } = await supabase.from("photos").select("owner_id").eq("id", photoId).maybeSingle();
  if (photo?.owner_id) {
    void insertNotification({ recipientId: photo.owner_id as string, actorId: profileId, type: "comment", photoId });
  }

  return { comment: data as unknown as Comment };
}

export async function deleteComment(commentId: string): Promise<{ error?: string }> {
  const profileId = await getMyProfileId();
  if (!profileId) return { error: "login_required" };

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("author_id", profileId);

  if (error) return { error: error.message };
  return {};
}
