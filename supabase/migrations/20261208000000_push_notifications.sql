create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid references public.slot_requests(id) on delete cascade,
  kind text not null check (kind in ('request', 'message', 'agreement', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "Users read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select public.account_access_state()) = 'active');
create policy "Users mark own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and (select public.account_access_state()) = 'active')
  with check (user_id = (select auth.uid()) and (select public.account_access_state()) = 'active');
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 1 and 2048),
  p256dh text not null check (char_length(p256dh) between 1 and 256),
  auth_key text not null check (char_length(auth_key) between 1 and 256),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;

create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  last_error text,
  unique (notification_id, subscription_id)
);
create index push_deliveries_pending_idx on public.push_deliveries (next_attempt_at) where delivered_at is null;
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from public, anon, authenticated;

create function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select public.account_access_state()) is distinct from 'active' then raise exception 'Sesión activa requerida.'; end if;
  if p_endpoint is null or p_endpoint !~* '^https://(fcm[.]googleapis[.]com|([a-z0-9-]+[.])*push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])*push[.]apple[.]com|([a-z0-9-]+[.])*notify[.]windows[.]com)/'
    or char_length(p_endpoint) > 2048
    or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$'
    or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{20,30}$' then
    raise exception 'La suscripción push es inválida.';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> (select auth.uid());
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_key)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth_key = excluded.auth_key, updated_at = now();
end;
$$;

create function public.unregister_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

create function public.push_subscription_registered(p_endpoint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and user_id = (select auth.uid()));
$$;

create function public.enqueue_notification_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_deliveries (notification_id, subscription_id)
  select new.id, s.id from public.push_subscriptions s where s.user_id = new.user_id;
  return new;
end;
$$;
create trigger notification_push after insert on public.notifications
for each row execute function public.enqueue_notification_push();

create function public.notify_slot_request_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target public.slot_requests%rowtype;
begin
  if tg_table_name = 'slot_requests' then
    if tg_op = 'INSERT' then
      insert into public.notifications (user_id, request_id, kind)
      select p.id, new.id, 'request' from public.profiles p where p.role = 'admin' and p.id is distinct from new.requester_id;
    elsif new.status in ('approved', 'rejected') and new.status is distinct from old.status and new.requester_id is not null then
      insert into public.notifications (user_id, request_id, kind) values (new.requester_id, new.id, new.status);
    end if;
  elsif tg_table_name = 'slot_request_messages' then
    select * into target from public.slot_requests where id = new.request_id;
    if new.sender_role = 'admin' and target.requester_id is not null and target.requester_id is distinct from new.sender_id then
      insert into public.notifications (user_id, request_id, kind) values (target.requester_id, target.id, 'message');
    elsif new.sender_role = 'artista' then
      insert into public.notifications (user_id, request_id, kind)
      select p.id, target.id, 'message' from public.profiles p where p.role = 'admin' and p.id is distinct from new.sender_id;
    end if;
  else
    select * into target from public.slot_requests where id = new.request_id;
    if target.requester_id is not null and target.requester_id is distinct from (select auth.uid()) then
      insert into public.notifications (user_id, request_id, kind) values (target.requester_id, target.id, 'agreement');
    end if;
  end if;
  return new;
end;
$$;
create trigger notify_new_slot_request after insert on public.slot_requests for each row execute function public.notify_slot_request_activity();
create trigger notify_slot_request_decision after update of status on public.slot_requests for each row execute function public.notify_slot_request_activity();
create trigger notify_slot_request_message after insert on public.slot_request_messages for each row execute function public.notify_slot_request_activity();
create trigger notify_slot_request_agreement after insert or update on public.slot_request_agreements for each row execute function public.notify_slot_request_activity();

create function public.claim_push_deliveries()
returns table (delivery_id uuid, endpoint text, p256dh text, auth_key text, kind text)
language sql security definer set search_path = '' as $$
  with picked as (
    select d.id from public.push_deliveries d
    join public.notifications n on n.id = d.notification_id
    join public.profiles p on p.id = n.user_id
    join auth.users u on u.id = p.id
    where d.delivered_at is null and d.attempts < 5 and d.next_attempt_at <= now()
      and (d.claimed_at is null or d.claimed_at < now() - interval '5 minutes')
      and not p.must_change_password and (u.banned_until is null or u.banned_until <= now())
    order by d.next_attempt_at, d.id for update of d skip locked limit 50
  ), claimed as (
    update public.push_deliveries d set claimed_at = now(), attempts = d.attempts + 1
    from picked p where d.id = p.id returning d.*
  )
  select c.id, s.endpoint, s.p256dh, s.auth_key, n.kind
  from claimed c join public.push_subscriptions s on s.id = c.subscription_id
  join public.notifications n on n.id = c.notification_id;
$$;

create function public.finish_push_delivery(p_delivery uuid, p_result text, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result = 'expired' then
    delete from public.push_subscriptions where id = (select d.subscription_id from public.push_deliveries d where d.id = p_delivery);
  elsif p_result = 'sent' then
    update public.push_deliveries set delivered_at = now(), claimed_at = null, last_error = null where id = p_delivery;
  elsif p_result = 'retry' then
    update public.push_deliveries set claimed_at = null, next_attempt_at = now() + interval '1 minute' * power(2, attempts),
      last_error = left(p_error, 500) where id = p_delivery;
  else raise exception 'Resultado de entrega inválido.';
  end if;
end;
$$;

revoke all on function public.register_push_subscription(text, text, text), public.unregister_push_subscription(text),
  public.push_subscription_registered(text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text), public.unregister_push_subscription(text),
  public.push_subscription_registered(text) to authenticated;
revoke all on function public.enqueue_notification_push(), public.notify_slot_request_activity(),
  public.claim_push_deliveries(), public.finish_push_delivery(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_push_deliveries(), public.finish_push_delivery(uuid, text, text) to service_role;

select cron.schedule('mamba-push-dispatch', '* * * * *', $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'mamba_push_dispatch_url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'mamba_push_dispatch_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  ) where exists (select 1 from vault.decrypted_secrets where name = 'mamba_push_dispatch_url')
      and exists (select 1 from vault.decrypted_secrets where name = 'mamba_push_dispatch_token');
$cron$);
