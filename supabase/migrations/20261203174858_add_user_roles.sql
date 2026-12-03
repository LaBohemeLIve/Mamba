do $$
begin
  create type public.app_role as enum ('admin', 'productor', 'asistente', 'artista');
exception
  when duplicate_object then null;
end;
$$;

alter table public.profiles
  add column if not exists role public.app_role not null default 'artista';

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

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
begin
  requested_username := nullif(
    regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^A-Za-z0-9_]', '', 'g'),
    ''
  );
  fallback_username := 'usuario_' || left(replace(new.id::text, '-', ''), 12);
  initial_role := case
    when not exists (select 1 from public.profiles) then 'admin'::public.app_role
    else 'artista'::public.app_role
  end;

  insert into public.profiles (id, username, role)
  values (
    new.id,
    case
      when requested_username is not null then left(requested_username, 30)
      else fallback_username
    end,
    initial_role
  )
  on conflict do nothing;

  if not found then
    insert into public.profiles (id, username, role)
    values (new.id, fallback_username, initial_role)
    on conflict (id) do nothing;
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
  if old.role = 'admin'::public.app_role
    and new.role <> 'admin'::public.app_role
    and not exists (
      select 1
      from public.profiles
      where role = 'admin'::public.app_role
        and id <> old.id
    )
  then
    raise exception 'Debe permanecer al menos un administrador';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_last_admin on public.profiles;
create trigger protect_last_admin
before update of role on public.profiles
for each row execute procedure public.protect_last_admin();

drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles"
on public.profiles
for select
to authenticated
using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
on public.profiles
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

grant update (username, role) on public.profiles to authenticated;

do $$
begin
  if (select count(*) from public.profiles) = 1
    and not exists (select 1 from public.profiles where role = 'admin') then
    update public.profiles set role = 'admin';
  end if;
end;
$$;