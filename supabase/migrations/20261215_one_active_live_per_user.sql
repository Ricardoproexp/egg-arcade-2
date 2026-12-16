create unique index if not exists live_streams_one_active_per_owner_idx
  on public.live_streams (owner_id)
  where status in ('starting', 'live');
