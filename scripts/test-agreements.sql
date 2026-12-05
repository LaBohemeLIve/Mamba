do $$
declare
  admin_id uuid;
  agreement_id uuid;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador para la prueba.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('test.agreement_admin', admin_id::text, true);
  insert into public.agreements (name, type, sound_included, sound_cost, description)
  values ('Acuerdo de prueba', 'fixed_cost', false, 0, 'Descripción') returning id into agreement_id;
  perform set_config('test.agreement_id', agreement_id::text, true);
end;
$$;

set local role authenticated;
do $$
declare
  affected integer;
begin
  if not exists (select 1 from public.agreements where id = current_setting('test.agreement_id')::uuid and minimum_tickets = 0 and sound_cost = 0) then
    raise exception 'Admin no puede leer el acuerdo o el cero no se guardó.';
  end if;
  update public.agreements set sound_included = true, sound_cost = null, name = 'Acuerdo editado'
    where id = current_setting('test.agreement_id')::uuid;
  if not exists (select 1 from public.agreements where id = current_setting('test.agreement_id')::uuid and sound_included and sound_cost is null and name = 'Acuerdo editado') then
    raise exception 'Admin no puede editar el acuerdo.';
  end if;
  begin
    update public.agreements set minimum_tickets = -1 where id = current_setting('test.agreement_id')::uuid;
    raise exception 'Se aceptó un mínimo negativo.';
  exception when check_violation then null;
  end;
  begin
    update public.agreements set type = 'invalid' where id = current_setting('test.agreement_id')::uuid;
    raise exception 'Se aceptó un tipo inválido.';
  exception when check_violation then null;
  end;
  begin
    update public.agreements set sound_included = false, sound_cost = null where id = current_setting('test.agreement_id')::uuid;
    raise exception 'Se aceptó sonido no incluido sin costo.';
  exception when check_violation then null;
  end;
  begin
    update public.agreements set sound_included = false, sound_cost = 1.234 where id = current_setting('test.agreement_id')::uuid;
    raise exception 'Se aceptaron más de dos decimales.';
  exception when check_violation then null;
  end;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select 1 from public.agreements where id = current_setting('test.agreement_id')::uuid) then
    raise exception 'Otro rol puede leer acuerdos.';
  end if;
  update public.agreements set name = 'No autorizado' where id = current_setting('test.agreement_id')::uuid;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Otro rol pudo editar un acuerdo.'; end if;
  delete from public.agreements where id = current_setting('test.agreement_id')::uuid;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Otro rol pudo eliminar un acuerdo.'; end if;
  begin
    insert into public.agreements (name, type, sound_included) values ('No autorizado', 'free', true);
    raise exception 'Otro rol pudo crear un acuerdo.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.agreement_admin'), true);
  delete from public.agreements where id = current_setting('test.agreement_id')::uuid;
  if exists (select 1 from public.agreements where id = current_setting('test.agreement_id')::uuid) then
    raise exception 'Admin no puede eliminar el acuerdo.';
  end if;
end;
$$;
