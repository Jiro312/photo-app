-- Stripe 連携に必要なカラムを追加
alter table public.profiles
  add column if not exists stripe_customer_id text unique;

-- 検索用インデックス
create index if not exists profiles_stripe_customer
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;
