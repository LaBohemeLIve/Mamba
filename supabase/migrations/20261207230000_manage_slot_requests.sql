create table public.slot_request_agreements (
  request_id uuid primary key references public.slot_requests(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  minimum_tickets integer not null check (minimum_tickets >= 0),
  type text not null check (type in ('free', 'ticket_percentage', 'fixed_cost', 'cache', 'other')),
  sound_included boolean not null,
  sound_cost numeric check (
    (sound_included and sound_cost is null) or
    (not sound_included and sound_cost is not null and sound_cost between 0 and 9999999999.99 and sound_cost = round(sound_cost, 2))
  ),
  included_consumptions text,
  description text,
  conditions text,
  updated_at timestamptz not null default now()
);
alter table public.slot_request_agreements enable row level security;
revoke all on public.slot_request_agreements from public, anon, authenticated;

create function public.request_agreement(p_request uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if (select public.account_access_state()) is distinct from 'active' or not exists (
    select 1 from public.slot_requests r
    where r.id = p_request and (r.requester_id = (select auth.uid()) or (select public.is_admin()))
  ) then raise exception 'No tienes acceso a esta solicitud.'; end if;
  return (select to_jsonb(a) - 'request_id' - 'updated_at' from public.slot_request_agreements a where a.request_id = p_request);
end;
$$;

create function public.save_request_agreement(p_request uuid, p_terms jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.slot_requests%rowtype;
begin
  if not (select public.is_admin()) then raise exception 'Solo un administrador puede enviar acuerdos.'; end if;
  select * into r from public.slot_requests where id = p_request for update;
  if not found or r.status <> 'pending' then raise exception 'La solicitud ya no está pendiente.'; end if;
  if jsonb_typeof(p_terms) is distinct from 'object' then raise exception 'El acuerdo es inválido.'; end if;
  insert into public.slot_request_agreements
    (request_id, name, minimum_tickets, type, sound_included, sound_cost, included_consumptions, description, conditions)
  values (p_request, btrim(p_terms->>'name'), (p_terms->>'minimum_tickets')::integer,
    p_terms->>'type', (p_terms->>'sound_included')::boolean, (p_terms->>'sound_cost')::numeric,
    nullif(btrim(p_terms->>'included_consumptions'), ''), nullif(btrim(p_terms->>'description'), ''),
    nullif(btrim(p_terms->>'conditions'), ''))
  on conflict (request_id) do update set
    name = excluded.name, minimum_tickets = excluded.minimum_tickets, type = excluded.type,
    sound_included = excluded.sound_included, sound_cost = excluded.sound_cost,
    included_consumptions = excluded.included_consumptions, description = excluded.description,
    conditions = excluded.conditions, updated_at = now();
end;
$$;

create function public.admin_slot_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Solo un administrador puede ver estas solicitudes.'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'slot_id', s.id, 'status', r.status, 'note', r.note,
      'created_at', r.created_at, 'project_name', a.project_name,
      'event_name', e.name, 'venue_name', v.name, 'date', e.start_date,
      'start_minute', s.start_minute, 'end_minute', s.end_minute
    ) order by e.start_date, s.start_minute, s.id, r.created_at, r.id), '[]'::jsonb)
    from public.slot_requests r
    join public.artists a on a.id = r.artist_id
    join public.agenda_slots s on s.id = r.slot_id
    join public.agenda_events e on e.id = s.event_id
    join public.venues v on v.id = e.venue_id
  );
end;
$$;

create or replace function public.request_slot(slot uuid, artist uuid, message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); created uuid; v_event_id uuid; current_slot public.agenda_slots%rowtype;
begin
  if (select public.account_access_state()) is distinct from 'active' then raise exception 'Sesión activa requerida.'; end if;
  if not exists (select 1 from public.artists a where a.id = artist and a.owner_id = me and a.archived_at is null) then
    raise exception 'Elige uno de tus proyectos activos.';
  end if;
  select s.event_id into v_event_id from public.agenda_slots s where s.id = slot;
  perform 1 from public.agenda_events e where e.id = v_event_id for update;
  select * into current_slot from public.agenda_slots s where s.id = slot and s.event_id = v_event_id for update;
  if not found or current_slot.show_name is not null or not exists (
    select 1 from public.agenda_events e where e.id = v_event_id
      and (e.start_date + current_slot.start_minute * interval '1 minute') > (now() at time zone 'America/Argentina/Buenos_Aires')
  ) then raise exception 'Esta fecha ya no está disponible.'; end if;
  if char_length(coalesce(message, '')) > 500 then raise exception 'El mensaje es demasiado largo.'; end if;
  begin
    insert into public.slot_requests (slot_id, artist_id, requester_id, note)
    values (slot, artist, me, nullif(btrim(coalesce(message, '')), '')) returning id into created;
  exception when unique_violation then
    raise exception 'Ya solicitaste esta fecha con este proyecto.';
  end;
  return created;
end;
$$;

create or replace function public.cancel_slot_request(request uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select public.account_access_state()) is distinct from 'active' then raise exception 'Sesión activa requerida.'; end if;
  update public.slot_requests set status = 'cancelled'
  where id = request and requester_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'La solicitud ya no se puede cancelar.'; end if;
end;
$$;

create function public.decide_slot_request(p_request uuid, p_decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.slot_requests%rowtype;
  v_event_id uuid;
  terms jsonb;
begin
  if not (select public.is_admin()) then raise exception 'Solo un administrador puede decidir solicitudes.'; end if;
  if p_decision not in ('approved', 'rejected') or p_decision is null then raise exception 'Decisión inválida.'; end if;
  select s.event_id into v_event_id from public.slot_requests r
    join public.agenda_slots s on s.id = r.slot_id where r.id = p_request;
  if not found then raise exception 'La solicitud ya no existe.'; end if;
  perform 1 from public.agenda_events e where e.id = v_event_id for update;
  perform 1 from public.agenda_slots s join public.slot_requests r on r.slot_id = s.id
    where r.id = p_request for update of s;
  select * into target from public.slot_requests where id = p_request for update;
  if not found or target.status <> 'pending' then raise exception 'La solicitud ya no está pendiente.'; end if;
  if p_decision = 'approved' then
    if not exists (select 1 from public.agenda_slots s join public.agenda_events e on e.id = s.event_id
      where s.id = target.slot_id and s.show_name is null
      and (e.start_date + s.start_minute * interval '1 minute') > (now() at time zone 'America/Argentina/Buenos_Aires')) then
      raise exception 'Esta fecha ya no está disponible.';
    end if;
    terms := public.request_agreement(p_request);
    if terms is null then raise exception 'Envía un acuerdo antes de confirmar la solicitud.'; end if;
    perform public.save_slot_show(target.slot_id, target.artist_id, terms, false);
    update public.slot_requests set status = 'rejected'
      where slot_id = target.slot_id and id <> p_request and status = 'pending';
  end if;
  update public.slot_requests set status = p_decision where id = p_request;
end;
$$;

revoke all on function public.request_agreement(uuid), public.save_request_agreement(uuid, jsonb),
  public.admin_slot_requests(), public.decide_slot_request(uuid, text) from public, anon;
grant execute on function public.request_agreement(uuid), public.save_request_agreement(uuid, jsonb),
  public.admin_slot_requests(), public.decide_slot_request(uuid, text) to authenticated;
