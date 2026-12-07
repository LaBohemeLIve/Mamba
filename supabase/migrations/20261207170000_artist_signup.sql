alter table public.profiles add column artist_id uuid unique references public.artists(id) on delete set null;
create index contacts_phones_idx on public.contacts using gin (phones);

create function public.normalize_phone(input text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits text;
  local_part text;
begin
  if input is null or input !~ '^[[:space:]]*\+?[0-9[:space:]().-]+$' then return null; end if;
  digits := regexp_replace(input, '[^0-9]', '', 'g');
  local_part := case
    when left(digits, 3) = '549' then substr(digits, 4)
    when left(digits, 2) = '54' then substr(digits, 3)
    else digits
  end;
  local_part := ltrim(local_part, '0');
  if char_length(local_part) not between 10 and 12 then return null; end if;
  return '+549' || local_part;
end;
$$;

create table public.artist_signup_attempts (
  id bigint generated always as identity primary key,
  attempt_key text not null,
  created_at timestamptz not null default now()
);
create index artist_signup_attempts_idx on public.artist_signup_attempts (attempt_key, created_at);
alter table public.artist_signup_attempts enable row level security;
revoke all on public.artist_signup_attempts from anon, authenticated;

create function public.signup_rate_limit(attempt_key text, max_attempts integer, window_length interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.artist_signup_attempts where created_at < now() - interval '1 day';
  if (select count(*) from public.artist_signup_attempts a where a.attempt_key = signup_rate_limit.attempt_key and a.created_at > now() - window_length) >= max_attempts then
    return false;
  end if;
  insert into public.artist_signup_attempts (attempt_key) values (attempt_key);
  return true;
end;
$$;

create function public.find_artist_signup(phone_input text)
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
    select a.id, a.project_name, a.contact_name, exists (select 1 from public.profiles p where p.artist_id = a.id) as taken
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

create function public.complete_artist_signup(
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

  update public.profiles set artist_id = target where id = user_id and artist_id is null;
  if not found then raise exception 'No se pudo vincular el usuario'; end if;
  return target;
end;
$$;

revoke all on function public.signup_rate_limit(text, integer, interval), public.find_artist_signup(text),
  public.complete_artist_signup(uuid, text, text, text, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.signup_rate_limit(text, integer, interval), public.find_artist_signup(text),
  public.complete_artist_signup(uuid, text, text, text, bigint, bigint, text) to service_role;
