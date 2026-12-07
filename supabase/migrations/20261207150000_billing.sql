create table public.billing_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('article', 'service')),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  price numeric(12, 2) not null default 0 check (price >= 0),
  stock integer check (stock is null or stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind = 'article') = (stock is not null))
);
create unique index billing_items_name_idx on public.billing_items (kind, lower(name));

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cash', 'virtual')),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index payment_methods_name_idx on public.payment_methods (lower(name));
create unique index payment_methods_single_cash_idx on public.payment_methods (kind) where kind = 'cash';
insert into public.payment_methods (kind, name) values ('cash', 'Efectivo');

create table public.billing_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  username text,
  action text not null,
  entity text not null,
  entity_name text not null,
  details text
);
create index billing_log_created_idx on public.billing_log (created_at desc);

create function public.guard_payment_methods()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.kind = 'cash' then raise exception 'El medio de pago Efectivo no se puede eliminar'; end if;
    return old;
  end if;
  if old.kind = 'cash' and (new.kind <> old.kind or new.name <> old.name) then
    raise exception 'Solo se puede activar o desactivar el medio de pago Efectivo';
  end if;
  if new.kind <> old.kind then raise exception 'No se puede cambiar el tipo de pago'; end if;
  return new;
end;
$$;
create trigger payment_methods_guard before update or delete on public.payment_methods
  for each row execute function public.guard_payment_methods();

create function public.guard_billing_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind <> old.kind then raise exception 'No se puede cambiar el tipo del artículo o servicio'; end if;
  return new;
end;
$$;
create trigger billing_items_guard before update on public.billing_items
  for each row execute function public.guard_billing_items();

create function public.billing_log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record := case when tg_op = 'DELETE' then old else new end;
  who text;
  act text;
  info text;
  kind_label text;
begin
  select username into who from public.profiles where id = auth.uid();
  if tg_table_name = 'billing_items' then
    kind_label := case rec.kind when 'article' then 'Artículo' else 'Servicio' end;
    if tg_op = 'INSERT' then
      act := 'Alta'; info := case when rec.kind = 'article' then 'Stock inicial: ' || rec.stock else null end;
    elsif tg_op = 'DELETE' then act := 'Baja';
    elsif new.stock is distinct from old.stock then act := 'Stock'; info := old.stock || ' → ' || new.stock;
    elsif new.active <> old.active then act := case when new.active then 'Activación' else 'Desactivación' end;
    else act := 'Edición'; end if;
  else
    kind_label := case rec.kind when 'cash' then 'Medio de pago (efectivo)' else 'Medio de pago (virtual)' end;
    if tg_op = 'INSERT' then act := 'Alta';
    elsif tg_op = 'DELETE' then act := 'Baja';
    elsif new.active <> old.active then act := case when new.active then 'Activación' else 'Desactivación' end;
    else act := 'Edición'; end if;
  end if;
  insert into public.billing_log (user_id, username, action, entity, entity_name, details)
  values (auth.uid(), who, act, kind_label, rec.name, info);
  return rec;
end;
$$;
create trigger billing_items_log after insert or update or delete on public.billing_items
  for each row execute function public.billing_log_change();
create trigger payment_methods_log after insert or update or delete on public.payment_methods
  for each row execute function public.billing_log_change();

alter table public.billing_items enable row level security;
alter table public.payment_methods enable row level security;
alter table public.billing_log enable row level security;
create policy "Admins manage billing items" on public.billing_items
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage payment methods" on public.payment_methods
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins read billing log" on public.billing_log
  for select to authenticated using ((select public.is_admin()));
revoke all on public.billing_items, public.payment_methods, public.billing_log from anon, authenticated;
grant select, insert, update, delete on public.billing_items, public.payment_methods to authenticated;
grant select on public.billing_log to authenticated;
revoke all on function public.guard_payment_methods(), public.guard_billing_items(), public.billing_log_change() from public, anon, authenticated;
