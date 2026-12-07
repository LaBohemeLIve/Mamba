create table public.contact_label_colors (
  name text primary key check (name = btrim(name) and char_length(name) between 1 and 50),
  color text not null check (color ~ '^#[0-9a-f]{6}$')
);

alter table public.contact_label_colors enable row level security;
create policy "Admins manage contact label colors" on public.contact_label_colors
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.contact_label_colors from anon, authenticated;
grant select, insert, update, delete on public.contact_label_colors to authenticated;

create function public.contact_label_stats()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', n.name, 'color', k.color, 'count', n.total) order by lower(n.name), n.name)
    from (
      select name, sum(total)::integer as total from (
        select label as name, count(*) as total from public.contacts c cross join lateral unnest(c.labels) label group by label
        union all
        select name, 0 from public.contact_label_colors
      ) u group by name
    ) n left join public.contact_label_colors k on k.name = n.name
  ), '[]'::jsonb);
end;
$$;

create function public.save_contact_label(label_name text, label_color text, previous_name text default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  new_name text := btrim(label_name);
  old_name text := nullif(btrim(previous_name), '');
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if new_name is null or char_length(new_name) not between 1 and 50 then raise exception 'El nombre de la etiqueta debe tener entre 1 y 50 caracteres'; end if;
  if label_color !~ '^#[0-9a-f]{6}$' then raise exception 'Color inválido'; end if;
  if old_name is not null and old_name <> new_name then
    update public.contacts
    set labels = array(select distinct case when l = old_name then new_name else l end from unnest(labels) l)
    where labels @> array[old_name];
    delete from public.contact_label_colors where name = old_name;
  end if;
  insert into public.contact_label_colors (name, color) values (new_name, label_color)
  on conflict (name) do update set color = excluded.color;
end;
$$;

create function public.delete_contact_label(label_name text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  update public.contacts set labels = array_remove(labels, label_name) where labels @> array[label_name];
  delete from public.contact_label_colors where name = label_name;
end;
$$;

create function public.bulk_contact_labels(contact_ids uuid[], add_labels text[], remove_labels text[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  additions text[] := array(select distinct btrim(l) from unnest(coalesce(add_labels, '{}')) l where btrim(l) <> '');
  removals text[] := array(select distinct btrim(l) from unnest(coalesce(remove_labels, '{}')) l where btrim(l) <> '');
  changed integer;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if cardinality(contact_ids) is null or cardinality(contact_ids) > 500 then raise exception 'Selección inválida'; end if;
  if exists (select 1 from unnest(additions || removals) l where char_length(l) > 50) then
    raise exception 'El nombre de la etiqueta no puede superar 50 caracteres';
  end if;
  update public.contacts
  set labels = array(select l from unnest(labels) l where l <> all (removals))
    || array(select a from unnest(additions) a where a <> all (labels) and a <> all (removals))
  where id = any (contact_ids);
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.contact_label_stats(), public.save_contact_label(text, text, text),
  public.delete_contact_label(text), public.bulk_contact_labels(uuid[], text[], text[]) from public, anon;
grant execute on function public.contact_label_stats(), public.save_contact_label(text, text, text),
  public.delete_contact_label(text), public.bulk_contact_labels(uuid[], text[], text[]) to authenticated;
