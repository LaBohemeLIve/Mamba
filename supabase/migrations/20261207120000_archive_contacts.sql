alter table public.contacts add column archived_at timestamptz;
create index contacts_archived_idx on public.contacts (archived_at) where archived_at is not null;

drop function public.list_contacts(text, text, text, integer, integer);
create function public.list_contacts(search text, category_filter text, label_filter text, page_number integer, page_size integer, archived boolean default false)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if page_number < 0 or page_size not in (10, 25, 50) or category_filter not in ('', 'artist', 'other', 'pending') then
    raise exception 'Filtro inválido';
  end if;
  with filtered as (
    select c.id, c.name, c.category, c.artist_id, c.project_name, c.phones, c.emails, c.labels, c.notes, c.archived_at,
      a.project_name as linked_project
    from public.contacts c left join public.artists a on a.id = c.artist_id
    where (c.archived_at is not null) = archived
      and (category_filter = '' or c.category = category_filter
      or (category_filter = 'pending' and c.category = 'artist' and c.artist_id is null))
      and (label_filter = '' or label_filter = any(c.labels))
      and (search = '' or strpos(lower(concat_ws(' ', c.name, c.project_name, a.project_name,
        array_to_string(c.phones, ' '), array_to_string(c.emails, ' '))), lower(search)) > 0)
  ), page as (
    select * from filtered order by name asc nulls last, id
    limit page_size offset (page_number::bigint * page_size)
  )
  select jsonb_build_object('total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(to_jsonb(page) order by page.name asc nulls last, page.id) from page), '[]'::jsonb))
  into result;
  return result;
end;
$$;

revoke all on function public.list_contacts(text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.list_contacts(text, text, text, integer, integer, boolean) to authenticated;
