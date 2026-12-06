do $$
declare
  before_phones text[] := array['11 2345-6789 ::: +54 9 11 4444-5555', '123 ::: 11 2345-6789'];
  expected text[] := array['+5491123456789', '+5491144445555', '123 ::: 11 2345-6789'];
  contact_id uuid;
begin
  if public.normalize_contact_phones(before_phones) is distinct from expected then
    raise exception 'La normalización o conservación de valores inválidos falló';
  end if;
  if public.normalize_contact_phones(expected) is distinct from expected then
    raise exception 'La normalización no es idempotente';
  end if;
  if public.normalize_contact_phones(array['+1 202 555 0123', '123', '11 2345-6789 ext 1'])
    is distinct from array['+54912025550123', '123', '11 2345-6789 ext 1'] then
    raise exception 'Falló el prefijo o la conservación de valores inválidos';
  end if;
  insert into public.contacts (name, category, phones) values ('Contacto de prueba', 'other', before_phones) returning id into contact_id;
  if not exists (select 1 from public.contacts where id = contact_id and phones = expected) then
    raise exception 'El teléfono nuevo no fue normalizado';
  end if;
  update public.contacts set phones = array['11 1234-5678'] where id = contact_id;
  if not exists (select 1 from public.contacts where id = contact_id and phones = array['+5491112345678']) then
    raise exception 'El teléfono editado no fue normalizado';
  end if;
end;
$$;
