"use server";

import { auth } from "@clerk/nextjs/server";
import { createAdminClient } from "@/lib/supabase-server";

export type AppNotification = {
  id: string;
  type: "pick" | "comment" | "follow";
  created_at: string;
  read_at: string | null;
  photo_id: string | null;
  actor: {
    id: string;
    display_name: string | null;
    username: string | null;
    avatar_url: string | null;
  };
  photo_thumb: string | null;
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

export async function getUnreadCount(): Promise<number> {
  const profileId = await getMyProfileId();
  if (!profileId) return 0;
  const supabase = createAdminClient();
  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_id", profileId)
    .is("read_at", null);
  return count ?? 0;
}

export async function getNotifications(): Promise<AppNotification[]> {
  const profileId = await getMyProfileId();
  if (!profileId) return [];
  const supabase = createAdminClient();

  const { data } = await supabase
    .from("notifications")
    .select("id, type, created_at, read_at, photo_id, actor_id")
    .eq("recipient_id", profileId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (!data?.length) return [];

  type NotifRow = { id: string; type: string; created_at: string; read_at: string | null; photo_id: string | null; actor_id: string };
  const rows = data as NotifRow[];

  const actorIds = [...new Set(rows.map((n) => n.actor_id))];
  const photoIds = [...new Set(rows.map((n) => n.photo_id).filter(Boolean))] as string[];

  const [profilesResult, photosResult] = await Promise.all([
    supabase.from("profiles").select("id, display_name, username, avatar_url").in("id", actorIds),
    photoIds.length > 0
      ? supabase.from("photos").select("id, cdn_url, storage_path").in("id", photoIds)
      : Promise.resolve({ data: [] as { id: string; cdn_url: string | null; storage_path: string | null }[] }),
  ]);

  const profileMap = new Map((profilesResult.data ?? []).map((p) => [p.id as string, p]));
  const photoMap = new Map(((photosResult.data ?? []) as { id: string; cdn_url: string | null; storage_path: string | null }[]).map((p) => [p.id, p]));
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;

  return rows.map((n) => {
    const actor = profileMap.get(n.actor_id);
    const photo = n.photo_id ? photoMap.get(n.photo_id) : undefined;
    return {
      id: n.id,
      type: n.type as "pick" | "comment" | "follow",
      created_at: n.created_at,
      read_at: n.read_at,
      photo_id: n.photo_id,
      actor: {
        id: n.actor_id,
        display_name: (actor?.display_name as string | null) ?? null,
        username: (actor?.username as string | null) ?? null,
        avatar_url: (actor?.avatar_url as string | null) ?? null,
      },
      photo_thumb: photo
        ? ((photo.cdn_url as string | null) ?? (photo.storage_path ? `${base}/storage/v1/object/public/photos/${photo.storage_path}` : null))
        : null,
    };
  });
}

export async function markAllRead(): Promise<void> {
  const profileId = await getMyProfileId();
  if (!profileId) return;
  const supabase = createAdminClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", profileId)
    .is("read_at", null);
}

// Called by other server actions when a social event occurs
export async function insertNotification({
  recipientId,
  actorId,
  type,
  photoId,
}: {
  recipientId: string;
  actorId: string;
  type: "pick" | "comment" | "follow";
  photoId?: string;
}): Promise<void> {
  if (recipientId === actorId) return;
  const supabase = createAdminClient();
  await supabase.from("notifications").insert({
    recipient_id: recipientId,
    actor_id: actorId,
    type,
    photo_id: photoId ?? null,
  });
}
