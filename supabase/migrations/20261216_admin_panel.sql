-- Admin panel: roles, bans, moderation reports and public app settings

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'moderator')),
  created_at timestamptz not null default now()
);

create table if not exists public.user_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  banned_at timestamptz not null default now(),
  banned_by uuid references auth.users(id) on delete set null
);

create table if not exists public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  target_kind text not null check (target_kind in ('post', 'group', 'live', 'user')),
  target_id text not null check (char_length(target_id) between 1 and 128),
  target_label text check (char_length(target_label) <= 240),
  reason text not null check (char_length(reason) between 1 and 120),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);

create index if not exists moderation_reports_open_idx
  on public.moderation_reports (status, created_at desc);

create table if not exists public.app_settings (
  key text primary key check (key ~ '^[a-z0-9_]{1,64}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Role helpers (security definer so RLS policies can read admin_roles safely)
create or replace function public.admin_role(p_uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select r.role from public.admin_roles r
  where r.user_id = p_uid and (p_uid = auth.uid() or public.is_moderator(auth.uid()));
$$;

create or replace function public.is_admin(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_roles r where r.user_id = p_uid and r.role = 'admin');
$$;

create or replace function public.is_moderator(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_roles r where r.user_id = p_uid and r.role in ('admin', 'moderator'));
$$;

-- Row level security
alter table public.admin_roles enable row level security;
alter table public.user_bans enable row level security;
alter table public.moderation_reports enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Users can view their own role; admins view all" on public.admin_roles;
create policy "Users can view their own role; admins view all"
  on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_moderator((select auth.uid())));

drop policy if exists "Users can view their own ban; moderators view all" on public.user_bans;
create policy "Users can view their own ban; moderators view all"
  on public.user_bans for select to authenticated
  using (user_id = (select auth.uid()) or public.is_moderator((select auth.uid())));

drop policy if exists "Moderators can read moderation reports" on public.moderation_reports;
create policy "Moderators can read moderation reports"
  on public.moderation_reports for select to authenticated
  using (public.is_moderator((select auth.uid())));

drop policy if exists "Anyone can submit an open report" on public.moderation_reports;
create policy "Anyone can submit an open report"
  on public.moderation_reports for insert to anon, authenticated
  with check (status = 'open' and resolved_at is null and resolved_by is null and (reporter_id is null or reporter_id = (select auth.uid())));

drop policy if exists "Anyone can read public app settings" on public.app_settings;
create policy "Anyone can read public app settings"
  on public.app_settings for select to anon, authenticated
  using (true);

drop policy if exists "Moderators can view all live streams" on public.live_streams;
create policy "Moderators can view all live streams"
  on public.live_streams for select to authenticated
  using (public.is_moderator((select auth.uid())));

-- Privileges
revoke execute on function public.admin_role(uuid) from public, anon;
revoke execute on function public.is_admin(uuid) from public, anon;
revoke execute on function public.is_moderator(uuid) from public, anon;
grant execute on function public.admin_role(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.is_moderator(uuid) to authenticated;

revoke all on public.admin_roles from anon;
revoke insert, update, delete on public.admin_roles from authenticated;
grant select on public.admin_roles to authenticated;

revoke all on public.user_bans from anon;
revoke insert, update, delete on public.user_bans from authenticated;
grant select on public.user_bans to authenticated;

revoke all on public.moderation_reports from anon;
revoke update, delete on public.moderation_reports from authenticated;
grant select, insert on public.moderation_reports to authenticated;
grant insert on public.moderation_reports to anon;

revoke insert, update, delete on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;

-- Admin RPCs
create or replace function public.admin_bootstrap_status() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_roles);
$$;

create or replace function public.admin_bootstrap() returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sessão necessária.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('egg-admin-bootstrap'));
  if exists (select 1 from public.admin_roles) then
    raise exception 'Já existe um administrador.' using errcode = '23505';
  end if;
  insert into public.admin_roles (user_id, role) values (v_uid, 'admin');
  return 'admin';
end;
$$;

create or replace function public.admin_list_users()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, role text, banned_at timestamptz, ban_reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, r.role, b.banned_at, b.reason
    from auth.users u
    left join public.admin_roles r on r.user_id = u.id
    left join public.user_bans b on b.user_id = u.id
    order by u.created_at desc nulls last;
end;
$$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_current text; v_admins integer;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar funções.' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('admin', 'moderator') then
    raise exception 'Função inválida.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0002';
  end if;
  select r.role into v_current from public.admin_roles r where r.user_id = p_user;
  if v_current = 'admin' and coalesce(p_role, '') <> 'admin' then
    select count(*) into v_admins from public.admin_roles r where r.role = 'admin';
    if v_admins <= 1 then
      raise exception 'Tem de existir pelo menos um administrador.' using errcode = '23514';
    end if;
  end if;
  if p_role is null then
    delete from public.admin_roles r where r.user_id = p_user;
  else
    insert into public.admin_roles (user_id, role) values (p_user, p_role)
    on conflict (user_id) do update set role = excluded.role;
  end if;
end;
$$;

create or replace function public.admin_set_ban(p_user uuid, p_banned boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target_role text;
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'Não podes suspender a tua própria conta.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Utilizador não encontrado.' using errcode = 'P0002';
  end if;
  select r.role into v_target_role from public.admin_roles r where r.user_id = p_user;
  if v_target_role is not null and not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem suspender moderadores.' using errcode = '42501';
  end if;
  if p_banned then
    insert into public.user_bans (user_id, reason, banned_by)
    values (p_user, nullif(left(coalesce(p_reason, ''), 300), ''), auth.uid())
    on conflict (user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by, banned_at = now();
  else
    delete from public.user_bans b where b.user_id = p_user;
  end if;
end;
$$;

create or replace function public.admin_resolve_report(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Estado inválido.' using errcode = '22023';
  end if;
  update public.moderation_reports r
    set status = p_status, resolved_at = now(), resolved_by = auth.uid()
    where r.id = p_id;
  if not found then raise exception 'Denúncia não encontrada.' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_delete_report(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  delete from public.moderation_reports r where r.id = p_id;
end;
$$;

create or replace function public.admin_end_live_stream(p_stream_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  update public.live_streams s
    set status = 'ended', ended_at = now()
    where s.id = p_stream_id and s.status in ('starting', 'live');
  return found;
end;
$$;

create or replace function public.admin_delete_live_stream(p_stream_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator(auth.uid()) then
    raise exception 'Acesso restrito à equipa de administração.' using errcode = '42501';
  end if;
  delete from public.live_streams s where s.id = p_stream_id;
end;
$$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Apenas administradores podem alterar definições.' using errcode = '42501';
  end if;
  if p_key is null or p_key !~ '^[a-z0-9_]{1,64}$' then
    raise exception 'Chave inválida.' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_by) values (p_key, p_value, auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
end;
$$;

revoke all on function public.admin_bootstrap_status() from public, anon;
revoke all on function public.admin_bootstrap() from public, anon;
revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
revoke all on function public.admin_set_ban(uuid, boolean, text) from public, anon;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon;
revoke all on function public.admin_delete_report(uuid) from public, anon;
revoke all on function public.admin_end_live_stream(uuid) from public, anon;
revoke all on function public.admin_delete_live_stream(uuid) from public, anon;
revoke all on function public.admin_set_setting(text, jsonb) from public, anon;
grant execute on function public.admin_bootstrap_status() to authenticated;
grant execute on function public.admin_bootstrap() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
grant execute on function public.admin_set_ban(uuid, boolean, text) to authenticated;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;
grant execute on function public.admin_delete_report(uuid) to authenticated;
grant execute on function public.admin_end_live_stream(uuid) to authenticated;
grant execute on function public.admin_delete_live_stream(uuid) to authenticated;
grant execute on function public.admin_set_setting(text, jsonb) to authenticated;
