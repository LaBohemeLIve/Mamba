create table public.slot_requests (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.agenda_slots(id) on delete cascade,
  artist_id uuid not null references public.artists(id) on delete cascade,
  requester_id uuid references public.profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create unique index slot_requests_one_pending_idx on public.slot_requests (slot_id, artist_id) where status = 'pending';
create index slot_requests_slot_idx on public.slot_requests (slot_id);
create index slot_requests_requester_idx on public.slot_requests (requester_id);
create index slot_requests_artist_idx on public.slot_requests (artist_id);

alter table public.slot_requests enable row level security;
create policy "Admins view slot requests" on public.slot_requests for select to authenticated using ((select public.is_admin()));
create policy "Users view own slot requests" on public.slot_requests for select to authenticated using (requester_id = (select auth.uid()));
revoke all on public.slot_requests from public, anon, authenticated;
grant select on public.slot_requests to authenticated;

create function public.available_slots()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slot_id', s.id, 'event_id', e.id, 'event_name', e.name, 'venue_name', v.name,
    'date', e.start_date, 'start_minute', s.start_minute, 'end_minute', s.end_minute)
    order by e.start_date, s.start_minute, s.id), '[]'::jsonb)
  from public.agenda_slots s
  join public.agenda_events e on e.id = s.event_id
  join public.venues v on v.id = e.venue_id
  where s.show_name is null
    and (e.start_date + s.start_minute * interval '1 minute') > (now() at time zone 'America/Argentina/Buenos_Aires')
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('artista', 'admin'));
$$;

create function public.request_slot(slot uuid, artist uuid, message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  created uuid;
begin
  if me is null then raise exception 'Sesión requerida'; end if;
  if not exists (select 1 from public.artists a where a.id = artist and a.owner_id = me and a.archived_at is null) then
    raise exception 'Elige uno de tus proyectos activos.';
  end if;
  if not exists (
    select 1 from public.agenda_slots s join public.agenda_events e on e.id = s.event_id
    where s.id = slot and s.show_name is null
      and (e.start_date + s.start_minute * interval '1 minute') > (now() at time zone 'America/Argentina/Buenos_Aires')
  ) then
    raise exception 'Esta fecha ya no está disponible.';
  end if;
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

create function public.my_slot_requests()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'status', r.status, 'note', r.note, 'created_at', r.created_at, 'project_name', a.project_name,
    'event_name', e.name, 'venue_name', v.name, 'date', e.start_date,
    'start_minute', s.start_minute, 'end_minute', s.end_minute) order by r.created_at desc, r.id), '[]'::jsonb)
  from public.slot_requests r
  join public.artists a on a.id = r.artist_id
  join public.agenda_slots s on s.id = r.slot_id
  join public.agenda_events e on e.id = s.event_id
  join public.venues v on v.id = e.venue_id
  where r.requester_id = (select auth.uid());
$$;

create function public.cancel_slot_request(request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.slot_requests set status = 'cancelled'
  where id = request and requester_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'La solicitud ya no se puede cancelar.'; end if;
end;
$$;

revoke all on function public.available_slots(), public.request_slot(uuid, uuid, text), public.my_slot_requests(), public.cancel_slot_request(uuid) from public, anon;
grant execute on function public.available_slots(), public.request_slot(uuid, uuid, text), public.my_slot_requests(), public.cancel_slot_request(uuid) to authenticated;
