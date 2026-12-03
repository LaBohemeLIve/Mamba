create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
  fallback_username text;
begin
  requested_username := nullif(
    regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^A-Za-z0-9_]', '', 'g'),
    ''
  );
  fallback_username := 'usuario_' || left(replace(new.id::text, '-', ''), 12);

  insert into public.profiles (id, username)
  values (
    new.id,
    case
      when requested_username is not null then left(requested_username, 30)
      else fallback_username
    end
  )
  on conflict do nothing;

  if not found then
    insert into public.profiles (id, username)
    values (new.id, fallback_username)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;
