create table public.artist_types (
  id bigint generated always as identity primary key,
  name text not null unique
);

create table public.music_genres (
  id bigint generated always as identity primary key,
  name text not null unique
);

insert into public.artist_types (name) values
  ('Solista'), ('Banda'), ('Banda de Covers'), ('Banda Tributo');

insert into public.music_genres (name) values
  ('Rock beat'), ('Blues rock'), ('Rock acústico'), ('Folk rock'),
  ('Rock progresivo'), ('Rock sinfónico'), ('Jazz'), ('Tango'), ('Folklore'),
  ('Heavy Metal'), ('New wave'), ('Pop rock'), ('Punk'), ('Post Punk'),
  ('Rockabilly'), ('Psychobilly'), ('Reggae'), ('Ska'), ('Metal Argentino'),
  ('Glam rock'), ('Rock Barrial'), ('Rock Rolinga'), ('Rock Alternativo'),
  ('Grunge'), ('Hardcore'), ('Skate punk'), ('Nü metal'), ('Rap'), ('Fusion'),
  ('Cumbia rock'), ('Rock electrónico'), ('Electropop rock'), ('Stoner'),
  ('Indie rock'), ('Indie pop'), ('Dream pop argentino'), ('Post-rock'),
  ('Garage rock revival'), ('Psicodélico'), ('Trap / Urbano'), ('Thrash metal');

create table public.artists (
  id uuid primary key default gen_random_uuid(),
  type_id bigint not null references public.artist_types(id),
  genre_id bigint not null references public.music_genres(id),
  project_name text not null check (char_length(btrim(project_name)) between 1 and 120),
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 120),
  phone text not null check (char_length(btrim(phone)) between 1 and 50),
  email text check (email is null or char_length(email) <= 254),
  member_count integer check (member_count is null or member_count between 1 and 10000),
  location text check (location is null or char_length(location) <= 200),
  ranking integer check (ranking is null or ranking between 1 and 5),
  conditions text,
  last_fee numeric(12,2) check (last_fee is null or last_fee >= 0),
  created_at timestamptz not null default now()
);

create index artists_project_name_idx on public.artists (project_name);
alter table public.artist_types enable row level security;
alter table public.music_genres enable row level security;
alter table public.artists enable row level security;

create policy "Admins can view artist types" on public.artist_types
  for select to authenticated using (public.is_admin());
create policy "Admins can view music genres" on public.music_genres
  for select to authenticated using (public.is_admin());
create policy "Admins manage artists" on public.artists
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.artist_types, public.music_genres, public.artists from anon, authenticated;
grant select on public.artist_types, public.music_genres to authenticated;
grant select, insert, update, delete on public.artists to authenticated;
