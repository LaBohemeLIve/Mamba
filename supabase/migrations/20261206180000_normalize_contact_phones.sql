alter table public.contacts add column phones_before_normalization text[];

create function public.normalize_contact_phones(input_phones text[])
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  original text;
  part text;
  digits text;
  normalized text;
  parts text[];
  normalized_parts text[];
  result text[] := '{}';
  valid boolean;
begin
  foreach original in array input_phones loop
    if original is null then
      result := array_append(result, original);
      continue;
    end if;
    parts := regexp_split_to_array(original, '\s*:::\s*|[;\n]');
    normalized_parts := '{}';
    valid := true;
    foreach part in array parts loop
      part := regexp_replace(part, '^[[:space:]]+|[[:space:]]+$', '', 'g');
      if part !~ '^\+?[0-9[:space:]().-]+$' then
        valid := false;
        exit;
      end if;
      digits := regexp_replace(part, '[^0-9]', '', 'g');
      normalized := case when left(digits, 3) = '549' then digits else '549' || digits end;
      if char_length(normalized) not between 13 and 15 then
        valid := false;
        exit;
      end if;
      normalized_parts := array_append(normalized_parts, '+' || normalized);
    end loop;
    result := result || case when valid then normalized_parts else array[original] end;
  end loop;
  return result;
end;
$$;

update public.contacts
set phones_before_normalization = phones,
    phones = public.normalize_contact_phones(phones)
where phones is distinct from public.normalize_contact_phones(phones);

create function public.normalize_contact_phones_on_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.phones := public.normalize_contact_phones(new.phones);
  return new;
end;
$$;

create trigger normalize_contact_phones
before insert or update of phones on public.contacts
for each row execute function public.normalize_contact_phones_on_write();
