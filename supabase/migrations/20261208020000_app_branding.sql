create table public.app_branding (
  singleton boolean primary key default true check (singleton),
  name text check (name is null or char_length(btrim(name)) between 1 and 120),
  slogan text check (slogan is null or char_length(btrim(slogan)) between 1 and 160),
  logo_file_id text check (logo_file_id is null or logo_file_id ~ '^[A-Za-z0-9_-]{10,150}$'),
  revision integer not null default 0 check (revision >= 0)
);

insert into public.app_branding (singleton) values (true);

alter table public.app_branding enable row level security;
create policy "Anyone can read app branding" on public.app_branding for select to anon, authenticated using (true);
revoke all on public.app_branding from public, anon, authenticated;
grant select on public.app_branding to anon, authenticated;

create function public.save_app_branding(p_name text, p_slogan text, p_logo_file_id text, p_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.app_branding%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Solo un administrador puede configurar la aplicación.'; end if;
  update public.app_branding
  set name = nullif(btrim(p_name), ''), slogan = nullif(btrim(p_slogan), ''),
    logo_file_id = nullif(btrim(p_logo_file_id), ''), revision = revision + 1
  where singleton and revision = p_revision returning * into saved;
  if not found then raise exception 'La configuración cambió. Recarga la página antes de guardar.'; end if;
  return to_jsonb(saved);
end;
$$;

revoke all on function public.save_app_branding(text, text, text, integer) from public, anon;
grant execute on function public.save_app_branding(text, text, text, integer) to authenticated;
