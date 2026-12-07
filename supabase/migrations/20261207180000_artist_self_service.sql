create or replace function public.artist_username(project text, owner uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  base text;
  candidate text;
begin
  base := regexp_replace(
    translate(btrim(project), 'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙâêîôûÂÊÎÔÛäëïöÄËÏÖçÇ', 'aeiouunAEIOUUNaeiouAEIOUaeiouAEIOUaeioAEIOcC'),
    '[^A-Za-z0-9]+', '_', 'g');
  base := btrim(base, '_');
  if char_length(base) < 3 then base := 'artista_' || base; end if;
  candidate := left(base, 30);
  if exists (select 1 from public.profiles p where p.username = candidate and p.id <> owner) then
    candidate := left(base, 25) || '_' || left(replace(owner::text, '-', ''), 4);
  end if;
  return candidate;
end;
$$;

create or replace function public.complete_artist_signup(
  user_id uuid, phone_input text, project text, contact text, type bigint, genre bigint, login_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text := public.normalize_phone(phone_input);
  lookup jsonb;
  target uuid;
begin
  if normalized is null then raise exception 'Teléfono inválido'; end if;
  perform pg_advisory_xact_lock(hashtext(normalized));
  lookup := public.find_artist_signup(normalized);

  if lookup ->> 'status' = 'artist' then
    target := (lookup ->> 'artist_id')::uuid;
    update public.artists set email = coalesce(email, login_email) where id = target;
  elsif lookup ->> 'status' = 'contact' then
    if char_length(btrim(coalesce(project, ''))) not between 1 and 120 or char_length(btrim(coalesce(contact, ''))) not between 1 and 120
      or type is null or genre is null then raise exception 'Faltan datos del artista'; end if;
    insert into public.artists (project_name, contact_name, type_id, genre_id, phone, email)
    values (btrim(project), btrim(contact), type, genre, normalized, login_email) returning id into target;
    update public.contacts set artist_id = target, category = 'artist', project_name = btrim(project)
    where phones && array[normalized, (public.normalize_contact_phones(array[phone_input]))[1]] and artist_id is null;
  else
    raise exception 'El teléfono no es elegible para registrarse';
  end if;

  update public.profiles set artist_id = target, username = public.artist_username((select a.project_name from public.artists a where a.id = target), user_id)
  where id = user_id and artist_id is null;
  if not found then raise exception 'No se pudo vincular el usuario'; end if;
  return target;
end;
$$;

revoke all on function public.artist_username(text, uuid) from public, anon, authenticated;
grant execute on function public.artist_username(text, uuid) to service_role;

create policy "Authenticated view artist types" on public.artist_types for select to authenticated using (true);
create policy "Authenticated view music genres" on public.music_genres for select to authenticated using (true);

create function public.my_artist()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'project_name', a.project_name, 'type_id', a.type_id, 'genre_id', a.genre_id,
    'contact_name', a.contact_name, 'phone', a.phone, 'email', a.email, 'member_count', a.member_count,
    'location', a.location, 'conditions', a.conditions, 'last_fee', a.last_fee, 'logo_file_id', a.logo_file_id)
  from public.profiles p join public.artists a on a.id = p.artist_id
  where p.id = (select auth.uid());
$$;

create function public.update_my_artist(
  project text, type bigint, genre bigint, contact text, contact_email text, members integer,
  place text, terms text, fee numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  select p.artist_id into target from public.profiles p where p.id = (select auth.uid());
  if target is null then raise exception 'Tu usuario no tiene una ficha de artista'; end if;
  update public.artists set
    project_name = btrim(project), type_id = type, genre_id = genre,
    contact_name = nullif(btrim(coalesce(contact, '')), ''), email = nullif(btrim(coalesce(contact_email, '')), ''),
    member_count = members, location = nullif(btrim(coalesce(place, '')), ''),
    conditions = nullif(btrim(coalesce(terms, '')), ''), last_fee = fee
  where id = target;
end;
$$;

revoke all on function public.my_artist(), public.update_my_artist(text, bigint, bigint, text, text, integer, text, text, numeric) from public, anon;
grant execute on function public.my_artist(), public.update_my_artist(text, bigint, bigint, text, text, integer, text, text, numeric) to authenticated;
