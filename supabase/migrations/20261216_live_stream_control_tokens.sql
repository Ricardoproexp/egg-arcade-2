-- The Arcade account gate is device-local, so live controls use a per-stream capability
-- instead of requiring a separate Supabase email/password account.
alter table public.live_streams
  alter column owner_id drop not null;

create table if not exists public.live_stream_controls (
  stream_id uuid primary key references public.live_streams(id) on delete cascade,
  token_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.live_stream_controls enable row level security;
revoke all on public.live_stream_controls from anon, authenticated;
grant all on public.live_stream_controls to service_role;
