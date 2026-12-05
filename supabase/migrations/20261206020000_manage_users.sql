alter table public.profiles
  add column must_change_password boolean not null default false,
  add column session_not_before timestamptz;

create or replace function public.account_access_state()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when u.id is null or p.id is null then 'unavailable'
    when u.banned_until > now() then 'blocked'
    when p.session_not_before is not null
      and coalesce((auth.jwt() ->> 'iat')::bigint, 0) <= floor(extract(epoch from p.session_not_before))
      then 'reauthenticate'
    when p.must_change_password then 'password_change'
    else 'active'
  end
  from (select auth.uid() as id) caller
  left join auth.users u on u.id = caller.id
  left join public.profiles p on p.id = caller.id;
$$;

revoke all on function public.account_access_state() from public, anon;
grant execute on function public.account_access_state() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.account_access_state() = 'active'
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles
  where id = auth.uid() and public.account_access_state() = 'active';
$$;

drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Users can view their own profile and admins can view all"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin());

create policy "Only active accounts can access profiles"
on public.profiles as restrictive
for all to authenticated
using (public.account_access_state() = 'active')
with check (public.account_access_state() = 'active');

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
  fallback_username text;
  initial_role public.app_role;
  managed boolean := coalesce(new.raw_app_meta_data ->> 'mamba_password_change', '') = 'true';
begin
  requested_username := nullif(
    regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^A-Za-z0-9_]', '', 'g'), ''
  );
  fallback_username := 'usuario_' || left(replace(new.id::text, '-', ''), 12);
  if managed then
    if requested_username is null or requested_username <> new.raw_user_meta_data ->> 'username' then
      raise exception 'Nombre de usuario inválido';
    end if;
    initial_role := (new.raw_app_meta_data ->> 'mamba_initial_role')::public.app_role;
    insert into public.profiles (id, username, role, must_change_password)
      values (new.id, requested_username, initial_role, true);
  else
    initial_role := case
      when not exists (select 1 from public.profiles) then 'admin'::public.app_role
      else 'artista'::public.app_role
    end;
    insert into public.profiles (id, username, role)
      values (new.id, coalesce(left(requested_username, 30), fallback_username), initial_role)
      on conflict do nothing;
    if not found then
      insert into public.profiles (id, username, role)
        values (new.id, fallback_username, initial_role)
        on conflict (id) do nothing;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and not old.must_change_password and new.role <> 'admin' then
    perform pg_advisory_xact_lock(hashtext('mamba_last_admin'));
    if exists (select 1 from auth.users where id = old.id and (banned_until is null or banned_until <= now()))
      and not exists (
        select 1 from public.profiles p join auth.users u on u.id = p.id
        where p.role = 'admin' and not p.must_change_password and p.id <> old.id
          and (u.banned_until is null or u.banned_until <= now())
      ) then
      raise exception 'Debe permanecer al menos un administrador activo';
    end if;
  end if;
  return new;
end;
$$;

create function public.protect_last_admin_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' or (new.banned_until > now() and (old.banned_until is null or old.banned_until <= now())))
    and exists (select 1 from public.profiles where id = old.id and role = 'admin' and not must_change_password)
    and (old.banned_until is null or old.banned_until <= now()) then
    perform pg_advisory_xact_lock(hashtext('mamba_last_admin'));
    if not exists (
      select 1 from public.profiles p join auth.users u on u.id = p.id
      where p.role = 'admin' and not p.must_change_password and p.id <> old.id
        and (u.banned_until is null or u.banned_until <= now())
    ) then
      raise exception 'Debe permanecer al menos un administrador activo';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.banned_until > now() and (old.banned_until is null or old.banned_until <= now()) then
    update public.profiles set session_not_before = clock_timestamp() where id = old.id;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger protect_last_admin_account
before delete or update of banned_until on auth.users
for each row execute function public.protect_last_admin_account();

create function public.complete_initial_password_change(target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set must_change_password = false, session_not_before = clock_timestamp()
  where id = target_id and must_change_password;
  if not found then raise exception 'No hay un cambio de contraseña pendiente'; end if;
end;
$$;

revoke all on function public.complete_initial_password_change(uuid) from public, anon, authenticated;
grant execute on function public.complete_initial_password_change(uuid) to service_role;

create function public.admin_update_user_profile(target_id uuid, target_username text, target_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede modificar usuarios'; end if;
  if target_id = auth.uid() and target_role <> 'admin' then raise exception 'No puedes modificar tu propio rol'; end if;
  update public.profiles set username = target_username, role = target_role where id = target_id;
  if not found then raise exception 'El usuario ya no existe'; end if;
end;
$$;

revoke all on function public.admin_update_user_profile(uuid, text, public.app_role) from public, anon;
grant execute on function public.admin_update_user_profile(uuid, text, public.app_role) to authenticated;

create function public.admin_list_users(
  search text default '', role_filter text default '', status_filter text default '',
  sort_column text default 'username', ascending boolean default true,
  page_number integer default 0, page_size integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede consultar usuarios'; end if;
  if sort_column not in ('username', 'email', 'role', 'created_at')
    or status_filter not in ('', 'active', 'pending', 'blocked')
    or role_filter not in ('', 'admin', 'productor', 'asistente', 'artista')
    or page_size not in (10, 25, 50) or page_number < 0 then
    raise exception 'Filtros de usuarios inválidos';
  end if;
  with filtered as (
    select p.id, p.username, p.role::text as role, p.created_at, u.email,
      (u.banned_until is not null and u.banned_until > now()) as blocked,
      p.must_change_password
    from public.profiles p join auth.users u on u.id = p.id
    where (search = '' or position(lower(search) in lower(p.username)) > 0
      or position(lower(search) in lower(coalesce(u.email, ''))) > 0)
      and (role_filter = '' or p.role::text = role_filter)
      and (
        status_filter = ''
        or (status_filter = 'blocked' and u.banned_until > now())
        or (status_filter = 'pending' and (u.banned_until is null or u.banned_until <= now()) and p.must_change_password)
        or (status_filter = 'active' and (u.banned_until is null or u.banned_until <= now()) and not p.must_change_password)
      )
  ), page as (
    select * from filtered
    order by
      case when sort_column = 'username' and ascending then lower(username) end asc,
      case when sort_column = 'username' and not ascending then lower(username) end desc,
      case when sort_column = 'email' and ascending then lower(email) end asc,
      case when sort_column = 'email' and not ascending then lower(email) end desc,
      case when sort_column = 'role' and ascending then role end asc,
      case when sort_column = 'role' and not ascending then role end desc,
      case when sort_column = 'created_at' and ascending then created_at end asc,
      case when sort_column = 'created_at' and not ascending then created_at end desc,
      id
    limit page_size offset (page_number::bigint * page_size)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(to_jsonb(page) order by
      case when sort_column = 'username' and ascending then lower(username) end asc,
      case when sort_column = 'username' and not ascending then lower(username) end desc,
      case when sort_column = 'email' and ascending then lower(email) end asc,
      case when sort_column = 'email' and not ascending then lower(email) end desc,
      case when sort_column = 'role' and ascending then role end asc,
      case when sort_column = 'role' and not ascending then role end desc,
      case when sort_column = 'created_at' and ascending then created_at end asc,
      case when sort_column = 'created_at' and not ascending then created_at end desc,
      id) from page), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.admin_list_users(text, text, text, text, boolean, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, text, text, text, boolean, integer, integer) to authenticated;
