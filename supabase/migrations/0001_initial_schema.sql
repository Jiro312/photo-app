-- ============================================================
-- profiles: Clerk user_id を基点にプランと枚数制限を管理
-- ============================================================
create table if not exists public.profiles (
  id            uuid primary key default gen_random_uuid(),
  clerk_user_id text unique not null,
  plan          text not null default 'free' check (plan in ('free', 'pro')),
  -- 無料枠の上限枚数。Proプランは NULL = 無制限
  max_photos    int default 30,
  -- 独自ドメイン（将来課金機能）
  custom_domain text unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ============================================================
-- photos: 写真本体とEXIF・ストレージ参照
-- ============================================================
create table if not exists public.photos (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  title           text,
  description     text,
  -- Supabase Storage: 原寸ファイルのパス
  storage_path    text not null,
  -- Cloudinary: 最適化配信用URL
  cdn_url         text,
  -- 撮影メタデータ（EXIFから自動抽出 or 手動入力）
  camera_make     text,
  camera_model    text,
  lens_model      text,
  f_number        numeric(5,2),
  shutter_speed   text,        -- "1/500" などの文字列で保持
  iso             int,
  focal_length_mm int,
  shot_at         timestamptz, -- EXIF DateTimeOriginal
  -- 位置情報
  gps_lat         double precision,
  gps_lng         double precision,
  -- 管理
  is_public       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.photos    enable row level security;

-- 自分のプロフィールのみ参照・更新可
create policy "profiles: owner select"
  on public.profiles for select
  using (clerk_user_id = current_setting('app.clerk_user_id', true));

create policy "profiles: owner update"
  on public.profiles for update
  using (clerk_user_id = current_setting('app.clerk_user_id', true));

-- 公開写真は誰でも閲覧可、自分の写真は全操作可
create policy "photos: public select"
  on public.photos for select
  using (is_public = true or owner_id = (
    select id from public.profiles
    where clerk_user_id = current_setting('app.clerk_user_id', true)
  ));

create policy "photos: owner insert"
  on public.photos for insert
  with check (owner_id = (
    select id from public.profiles
    where clerk_user_id = current_setting('app.clerk_user_id', true)
  ));

create policy "photos: owner update"
  on public.photos for update
  using (owner_id = (
    select id from public.profiles
    where clerk_user_id = current_setting('app.clerk_user_id', true)
  ));

create policy "photos: owner delete"
  on public.photos for delete
  using (owner_id = (
    select id from public.profiles
    where clerk_user_id = current_setting('app.clerk_user_id', true)
  ));

-- ============================================================
-- 無料枠チェック: 投稿前に枚数上限を検証するトリガー
-- ============================================================
create or replace function public.check_photo_quota()
returns trigger language plpgsql security definer as $$
declare
  _max   int;
  _count bigint;
begin
  _max   := (select max_photos from public.profiles where id = new.owner_id);
  if _max is null then return new; end if;
  _count := (select count(*) from public.photos where owner_id = new.owner_id);
  if _count >= _max then
    raise exception 'FREE_QUOTA_EXCEEDED: max % photos allowed on free plan', _max;
  end if;
  return new;
end;
$$;

create trigger enforce_photo_quota
  before insert on public.photos
  for each row execute function public.check_photo_quota();

-- ============================================================
-- updated_at 自動更新
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger photos_updated_at
  before update on public.photos
  for each row execute function public.set_updated_at();

-- ============================================================
-- インデックス
-- ============================================================
create index if not exists photos_owner_created
  on public.photos (owner_id, created_at desc);

create index if not exists photos_gps
  on public.photos (gps_lat, gps_lng)
  where gps_lat is not null;
