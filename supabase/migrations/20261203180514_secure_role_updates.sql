revoke update (username, role, theme) on public.profiles from authenticated;
grant update (username, theme) on public.profiles to authenticated;

create or replace function public.update_profile_role(
  target_id uuid,
  target_role public.app_role
)
returns table (
  id uuid,
  username text,
  role public.app_role,
  theme public.app_theme,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede modificar roles';
  end if;

  if target_id = auth.uid() then
    raise exception 'No puedes modificar tu propio rol';
  end if;

  return query
  update public.profiles as profile
  set role = target_role
  where profile.id = target_id
  returning profile.id, profile.username, profile.role, profile.theme, profile.created_at;
end;
$$;

revoke all on function public.update_profile_role(uuid, public.app_role) from public;
grant execute on function public.update_profile_role(uuid, public.app_role) to authenticated;