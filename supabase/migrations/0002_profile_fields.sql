-- プロフィール表示・編集に必要なフィールドを追加
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists bio          text,
  add column if not exists avatar_url   text,
  add column if not exists gear         text;

-- アバター画像用ストレージバケット（Supabase ダッシュボードで作成する場合は不要）
-- insert into storage.buckets (id, name, public)
-- values ('avatars', 'avatars', true)
-- on conflict (id) do nothing;
