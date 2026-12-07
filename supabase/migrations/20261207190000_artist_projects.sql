alter table public.artists
  add column owner_id uuid references public.profiles(id) on delete set null,
  add column archived_at timestamptz;
create index artists_owner_idx on public.artists (owner_id);

update public.artists a set owner_id = p.id from public.profiles p where p.artist_id = a.id;

drop function public.my_artist();
drop function public.update_my_artist(text, bigint, bigint, text, text, integer, text, text, numeric);
alter table public.profiles drop column artist_id;

create or replace function public.find_artist_signup(phone_input text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  normalized text := public.normalize_phone(phone_input);
  keys text[];
  found_artist record;
  found_contact record;
  matched boolean := false;
begin
  if normalized is null then return jsonb_build_object('status', 'invalid'); end if;
  keys := array[normalized, (public.normalize_contact_phones(array[phone_input]))[1]];

  for found_artist in
    select a.id, a.project_name, a.contact_name, a.owner_id is not null as taken
    from public.artists a
    where public.normalize_phone(a.phone) = normalized
      or exists (select 1 from public.contacts c where c.artist_id = a.id and c.phones && keys)
    order by a.created_at, a.id
  loop
    matched := true;
    if not found_artist.taken then
      return jsonb_build_object('status', 'artist', 'artist_id', found_artist.id,
        'project_name', found_artist.project_name, 'contact_name', found_artist.contact_name);
    end if;
  end loop;
  if matched then return jsonb_build_object('status', 'taken'); end if;

  select c.id, c.name into found_contact from public.contacts c
  where c.phones && keys and c.artist_id is null order by c.created_at, c.id limit 1;
  if found_contact.id is not null then
    return jsonb_build_object('status', 'contact', 'contact_name', found_contact.name);
  end if;
  return jsonb_build_object('status', 'none');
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

  update public.artists set owner_id = user_id where id = target and owner_id is null;
  if not found then raise exception 'No se pudo vincular el usuario'; end if;
  update public.profiles set username = public.artist_username((select a.project_name from public.artists a where a.id = target), user_id)
  where id = user_id;
  return target;
end;
$$;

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
    'location', a.location, 'conditions', a.conditions, 'last_fee', a.last_fee, 'logo_file_id', a.logo_file_id,
    'archived_at', a.archived_at) order by a.archived_at is not null, a.created_at, a.id), '[]'::jsonb)
  from public.artists a where a.owner_id = (select auth.uid());
$$;

create function public.save_my_artist(
  artist uuid, project text, type bigint, genre bigint, contact text, contact_email text, members integer,
  place text, terms text, fee numeric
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
    insert into public.artists (project_name, type_id, genre_id, contact_name, phone, email, member_count, location, conditions, last_fee, owner_id)
    values (btrim(project), type, genre, coalesce(nullif(btrim(coalesce(contact, '')), ''), base.contact_name, btrim(project)), base.phone,
      nullif(btrim(coalesce(contact_email, '')), ''), members, nullif(btrim(coalesce(place, '')), ''),
      nullif(btrim(coalesce(terms, '')), ''), fee, me)
    returning id into target;
    return target;
  end if;

  update public.artists set
    project_name = btrim(project), type_id = type, genre_id = genre,
    contact_name = nullif(btrim(coalesce(contact, '')), ''), email = nullif(btrim(coalesce(contact_email, '')), ''),
    member_count = members, location = nullif(btrim(coalesce(place, '')), ''),
    conditions = nullif(btrim(coalesce(terms, '')), ''), last_fee = fee
  where id = artist and owner_id = me;
  if not found then raise exception 'Proyecto no encontrado'; end if;
  return artist;
end;
$$;

create function public.archive_my_artist(artist uuid, archive boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.artists set archived_at = case when archive then coalesce(archived_at, now()) else null end
  where id = artist and owner_id = (select auth.uid());
  if not found then raise exception 'Proyecto no encontrado'; end if;
end;
$$;

revoke all on function public.my_artists(), public.archive_my_artist(uuid, boolean),
  public.save_my_artist(uuid, text, bigint, bigint, text, text, integer, text, text, numeric) from public, anon;
grant execute on function public.my_artists(), public.archive_my_artist(uuid, boolean),
  public.save_my_artist(uuid, text, bigint, bigint, text, text, integer, text, text, numeric) to authenticated;
