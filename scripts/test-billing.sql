do $$
declare admin_id uuid;
begin
  select p.id into admin_id from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'admin' and not p.must_change_password and (u.banned_until is null or u.banned_until <= now()) limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador activo.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'iat', extract(epoch from now())::bigint + 60)::text, true);
end;
$$;

set local role authenticated;
do $$
declare cash uuid; item uuid; pm uuid;
begin
  insert into public.billing_items (kind, name, price, stock) values ('article', 'Púa', 500, 10) returning id into item;
  insert into public.billing_items (kind, name, price) values ('service', 'Afinación', 3000);
  begin insert into public.billing_items (kind, name, stock) values ('service', 'X', 1); raise exception 'Servicio con stock aceptado';
  exception when check_violation then null; end;
  begin insert into public.billing_items (kind, name) values ('article', 'Y'); raise exception 'Artículo sin stock aceptado';
  exception when check_violation then null; end;
  update public.billing_items set stock = 7 where id = item;
  update public.billing_items set active = false where id = item;
  begin update public.billing_items set stock = -1 where id = item; raise exception 'Stock negativo aceptado';
  exception when check_violation then null; end;
  select id into cash from public.payment_methods where kind = 'cash';
  begin delete from public.payment_methods where id = cash; raise exception 'Efectivo eliminado';
  exception when others then if sqlerrm = 'Efectivo eliminado' then raise; end if; end;
  begin update public.payment_methods set name = 'Otro' where id = cash; raise exception 'Efectivo renombrado';
  exception when others then if sqlerrm = 'Efectivo renombrado' then raise; end if; end;
  update public.payment_methods set active = false where id = cash;
  begin insert into public.payment_methods (kind, name) values ('cash', 'Efectivo 2'); raise exception 'Segundo efectivo aceptado';
  exception when unique_violation then null; end;
  insert into public.payment_methods (kind, name) values ('virtual', 'Mercado Pago') returning id into pm;
  update public.payment_methods set name = 'MP' where id = pm;
  delete from public.payment_methods where id = pm;
  if (select count(*) from public.billing_log where username is not null) < 8
    or not exists (select 1 from public.billing_log where action = 'Stock' and details = '10 → 7')
    or not exists (select 1 from public.billing_log where action = 'Alta' and details = 'Stock inicial: 10') then raise exception 'Log incompleto'; end if;
  begin insert into public.billing_log (action, entity, entity_name) values ('x', 'y', 'z'); raise exception 'Log escribible';
  exception when insufficient_privilege then null; end;
end;
$$;
