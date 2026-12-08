create table public.slot_request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.slot_requests(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  sender_role text not null check (sender_role in ('admin', 'artista')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index slot_request_messages_request_idx on public.slot_request_messages (request_id, created_at, id);

alter table public.slot_request_messages enable row level security;
revoke all on public.slot_request_messages from public, anon, authenticated;

create function public.slot_request_conversation(p_request uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select public.account_access_state()) is distinct from 'active' or not exists (
    select 1 from public.slot_requests r
    where r.id = p_request and (r.requester_id = (select auth.uid()) or (select public.is_admin()))
  ) then
    raise exception 'No tienes acceso a esta conversación.';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'sender_id', m.sender_id, 'sender_role', m.sender_role,
      'sender_name', p.username, 'body', m.body, 'created_at', m.created_at
    ) order by m.created_at, m.id), '[]'::jsonb)
    from public.slot_request_messages m
    left join public.profiles p on p.id = m.sender_id
    where m.request_id = p_request
  );
end;
$$;

create function public.send_slot_request_message(p_request uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  request_record public.slot_requests%rowtype;
  message_id uuid;
  role_name text;
begin
  if (select public.account_access_state()) is distinct from 'active' then raise exception 'Sesión activa requerida.'; end if;
  select * into request_record from public.slot_requests where id = p_request for update;
  if not found or (request_record.requester_id is distinct from me and not (select public.is_admin())) then
    raise exception 'No tienes acceso a esta conversación.';
  end if;
  if request_record.status <> 'pending' then
    raise exception 'Esta conversación está cerrada.';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 2000 then
    raise exception 'Escribe un mensaje de hasta 2000 caracteres.';
  end if;
  role_name := case when (select public.is_admin()) then 'admin' else 'artista' end;
  insert into public.slot_request_messages (request_id, sender_id, sender_role, body)
  values (p_request, me, role_name, btrim(p_body)) returning id into message_id;
  return message_id;
end;
$$;

revoke all on function public.slot_request_conversation(uuid), public.send_slot_request_message(uuid, text) from public, anon;
grant execute on function public.slot_request_conversation(uuid), public.send_slot_request_message(uuid, text) to authenticated;
