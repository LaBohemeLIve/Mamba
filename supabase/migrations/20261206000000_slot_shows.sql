create table public.slot_shows (
  slot_id uuid primary key references public.agenda_slots(id) on delete cascade,
  artist_id uuid references public.artists(id) on delete set null,
  agreement_name text not null check (char_length(btrim(agreement_name)) between 1 and 120),
  minimum_tickets integer not null check (minimum_tickets >= 0),
  type text not null check (type in ('free', 'ticket_percentage', 'fixed_cost', 'cache', 'other')),
  sound_included boolean not null,
  sound_cost numeric check (
    (sound_included and sound_cost is null) or
    (not sound_included and sound_cost is not null and sound_cost between 0 and 9999999999.99 and sound_cost = round(sound_cost, 2))
  ),
  included_consumptions text,
  description text,
  conditions text
);
alter table public.slot_shows enable row level security;
create policy "Admins can view slot shows" on public.slot_shows
  for select to authenticated using (public.is_admin());
revoke all on public.slot_shows from public, anon, authenticated;
grant select on public.slot_shows to authenticated;

create function public.clear_slot_show_details()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.show_name is null then
    delete from public.slot_shows where slot_id = new.id;
  end if;
  return new;
end;
$$;
create trigger clear_slot_show_details after update of show_name on public.agenda_slots
for each row when (new.show_name is null) execute function public.clear_slot_show_details();

create function public.save_slot_show(p_slot_id uuid, p_artist_id uuid, p_terms jsonb, p_edit boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event_id uuid;
  v_show_name text;
  v_artist_name text;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede modificar la agenda.'; end if;
  select event_id into v_event_id from public.agenda_slots where id = p_slot_id;
  if not found then raise exception 'El slot ya no existe.'; end if;
  perform 1 from public.agenda_events where id = v_event_id for update;
  if not found then raise exception 'El evento ya no existe.'; end if;
  select show_name into v_show_name from public.agenda_slots where id = p_slot_id and event_id = v_event_id for update;
  if not found then raise exception 'El slot ya no existe.'; end if;
  if p_edit is null or (p_edit and v_show_name is null) or (not p_edit and v_show_name is not null) then
    raise exception 'El estado del slot cambió; actualiza la agenda.';
  end if;
  select project_name into v_artist_name from public.artists where id = p_artist_id;
  if not found then raise exception 'Selecciona un artista disponible.'; end if;
  if jsonb_typeof(p_terms) is distinct from 'object' then raise exception 'Los términos del acuerdo son inválidos.'; end if;
  update public.agenda_slots set show_name = v_artist_name where id = p_slot_id;
  insert into public.slot_shows (slot_id, artist_id, agreement_name, minimum_tickets, type, sound_included, sound_cost, included_consumptions, description, conditions)
  values (p_slot_id, p_artist_id, btrim(p_terms->>'name'), (p_terms->>'minimum_tickets')::integer,
    p_terms->>'type', (p_terms->>'sound_included')::boolean, (p_terms->>'sound_cost')::numeric,
    nullif(btrim(p_terms->>'included_consumptions'), ''), nullif(btrim(p_terms->>'description'), ''), nullif(btrim(p_terms->>'conditions'), ''))
  on conflict (slot_id) do update set artist_id = excluded.artist_id, agreement_name = excluded.agreement_name,
    minimum_tickets = excluded.minimum_tickets, type = excluded.type, sound_included = excluded.sound_included,
    sound_cost = excluded.sound_cost, included_consumptions = excluded.included_consumptions,
    description = excluded.description, conditions = excluded.conditions;
end;
$$;

create function public.slot_action(p_slot_id uuid, p_action text, p_expected_occupied boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event_id uuid;
  v_show_name text;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede modificar la agenda.'; end if;
  select event_id into v_event_id from public.agenda_slots where id = p_slot_id;
  if not found then raise exception 'El slot ya no existe.'; end if;
  perform 1 from public.agenda_events where id = v_event_id for update;
  if not found then raise exception 'El evento ya no existe.'; end if;
  select show_name into v_show_name from public.agenda_slots where id = p_slot_id and event_id = v_event_id for update;
  if not found then raise exception 'El slot ya no existe.'; end if;
  if p_expected_occupied is null or (v_show_name is not null) is distinct from p_expected_occupied then
    raise exception 'El estado del slot cambió; actualiza la agenda.';
  end if;
  case p_action
    when 'clear' then
      if v_show_name is null then raise exception 'El slot ya está vacío.'; end if;
      update public.agenda_slots set show_name = null where id = p_slot_id;
    when 'delete' then delete from public.agenda_slots where id = p_slot_id;
    else raise exception 'Acción de slot inválida.';
  end case;
end;
$$;
revoke all on function public.clear_slot_show_details() from public, anon, authenticated;
revoke all on function public.save_slot_show(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.slot_action(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.save_slot_show(uuid, uuid, jsonb, boolean) to authenticated;
grant execute on function public.slot_action(uuid, text, boolean) to authenticated;
