create table if not exists public.live_streams (
  id uuid primary key default gen_random_uuid(),
  room_name text not null unique,
  host_identity text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  creator_name text not null check (char_length(creator_name) between 1 and 48),
  title text not null check (char_length(title) between 1 and 100),
  game text not null check (char_length(game) between 1 and 48),
  source text not null check (source in ('camera', 'screen')),
  status text not null default 'starting' check (status in ('starting', 'live', 'ended')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);

create index if not exists live_streams_public_feed_idx
  on public.live_streams (status, started_at desc)
  where status = 'live';

alter table public.live_streams enable row level security;

drop policy if exists "Anyone can view active Egg Arcade streams" on public.live_streams;
create policy "Anyone can view active Egg Arcade streams"
  on public.live_streams for select
  to anon, authenticated
  using (status = 'live');

drop policy if exists "Owners can view their own stream records" on public.live_streams;
create policy "Owners can view their own stream records"
  on public.live_streams for select
  to authenticated
  using (auth.uid() = owner_id);

grant select on public.live_streams to anon, authenticated;
revoke insert, update, delete on public.live_streams from anon, authenticated;
