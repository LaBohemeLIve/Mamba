create index notifications_unread_messages_idx
  on public.notifications (user_id, request_id)
  where kind = 'message' and read_at is null;

create or replace function public.admin_slot_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Solo un administrador puede ver estas solicitudes.'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'slot_id', s.id, 'status', r.status, 'note', r.note,
      'created_at', r.created_at, 'project_name', a.project_name,
      'event_name', e.name, 'venue_name', v.name, 'date', e.start_date,
      'start_minute', s.start_minute, 'end_minute', s.end_minute,
      'unread_messages', coalesce(unread.message_count, 0)
    ) order by e.start_date, s.start_minute, s.id, r.created_at, r.id), '[]'::jsonb)
    from public.slot_requests r
    join public.artists a on a.id = r.artist_id
    join public.agenda_slots s on s.id = r.slot_id
    join public.agenda_events e on e.id = s.event_id
    join public.venues v on v.id = e.venue_id
    left join (
      select n.request_id, count(*) as message_count
      from public.notifications n
      where n.user_id = (select auth.uid()) and n.kind = 'message' and n.read_at is null
      group by n.request_id
    ) unread on unread.request_id = r.id
  );
end;
$$;
