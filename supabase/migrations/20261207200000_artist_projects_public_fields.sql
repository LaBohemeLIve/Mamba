drop function public.my_artists();
drop function public.save_my_artist(uuid, text, bigint, bigint, text, text, integer, text, text, numeric);

create function public.my_artists()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'project_name', a.project_name, 'type_id', a.type_id, 'genre_id', a.genre_id,
    'contact_name', a.contact_name, 'phone', a.phone, 'email', a.email, 'member_count', a.member_count,
    'location', a.location, 'logo_file_id', a.logo_file_id, 'archived_at', a.archived_at)
    order by a.archived_at is not null, a.created_at, a.id), '[]'::jsonb)
  from public.artists a where a.owner_id = (select auth.uid());
$$;

create function public.save_my_artist(
  artist uuid, project text, type bigint, genre bigint, contact text, contact_email text, members integer, place text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  base record;
  target uuid;
begin
  if me is null then raise exception 'Sesión requerida'; end if;
  select a.phone, a.contact_name into base from public.artists a where a.owner_id = me order by a.created_at, a.id limit 1;
  if base.phone is null then raise exception 'Tu usuario no tiene una ficha de artista'; end if;

  if artist is null then
    insert into public.artists (project_name, type_id, genre_id, contact_name, phone, email, member_count, location, owner_id)
    values (btrim(project), type, genre, coalesce(nullif(btrim(coalesce(contact, '')), ''), base.contact_name, btrim(project)), base.phone,
      nullif(btrim(coalesce(contact_email, '')), ''), members, nullif(btrim(coalesce(place, '')), ''), me)
    returning id into target;
    return target;
  end if;

  update public.artists set
    project_name = btrim(project), type_id = type, genre_id = genre,
    contact_name = nullif(btrim(coalesce(contact, '')), ''), email = nullif(btrim(coalesce(contact_email, '')), ''),
    member_count = members, location = nullif(btrim(coalesce(place, '')), '')
  where id = artist and owner_id = me;
  if not found then raise exception 'Proyecto no encontrado'; end if;
  return artist;
end;
$$;

revoke all on function public.my_artists(), public.save_my_artist(uuid, text, bigint, bigint, text, text, integer, text) from public, anon;
grant execute on function public.my_artists(), public.save_my_artist(uuid, text, bigint, bigint, text, text, integer, text) to authenticated;
