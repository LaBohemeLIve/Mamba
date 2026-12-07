create function public.mark_password_reset(target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set must_change_password = true, session_not_before = clock_timestamp() where id = target_id;
  if not found then raise exception 'Usuario no encontrado'; end if;
end;
$$;

revoke all on function public.mark_password_reset(uuid) from public, anon, authenticated;
grant execute on function public.mark_password_reset(uuid) to service_role;

create or replace function public.admin_list_users(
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
  if sort_column not in ('username', 'email', 'role', 'created_at', 'last_sign_in_at')
    or status_filter not in ('', 'active', 'pending', 'blocked')
    or role_filter not in ('', 'admin', 'productor', 'asistente', 'artista')
    or page_size not in (10, 25, 50) or page_number < 0 then
    raise exception 'Filtros de usuarios inválidos';
  end if;
  with filtered as (
    select p.id, p.username, p.role::text as role, p.created_at, u.email, u.last_sign_in_at,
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
      case when sort_column = 'last_sign_in_at' and ascending then last_sign_in_at end asc nulls last,
      case when sort_column = 'last_sign_in_at' and not ascending then last_sign_in_at end desc nulls last,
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
      case when sort_column = 'last_sign_in_at' and ascending then last_sign_in_at end asc nulls last,
      case when sort_column = 'last_sign_in_at' and not ascending then last_sign_in_at end desc nulls last,
      id) from page), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
