-- Security records are private, server-written and independent of email delivery.
create table public.security_login_devices (
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid not null,
  first_seen_at timestamptz not null default now(),
  primary key(user_id, device_id)
);
create table public.security_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  device_label text not null check(length(device_label) between 1 and 100),
  logged_in_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  is_new_device boolean not null,
  read_at timestamptz,
  email_status text not null default 'skipped' check(email_status in ('skipped','reserved','sent','failed')),
  email_reserved_at timestamptz,
  unique(user_id, session_id)
);
create index security_login_events_owner_time on public.security_login_events(user_id, recorded_at desc);
create table public.security_email_daily_usage (
  day date primary key,
  reserved_count integer not null default 0 check(reserved_count >= 0)
);
alter table public.security_login_devices enable row level security;
alter table public.security_login_events enable row level security;
alter table public.security_email_daily_usage enable row level security;
revoke all on public.security_login_devices, public.security_login_events, public.security_email_daily_usage from anon, authenticated;
grant select on public.security_login_events to authenticated;
create policy security_history_owner on public.security_login_events for select to authenticated using(user_id=auth.uid());

-- Parameters that control identity, quotas or delivery are NEVER accepted from an
-- authenticated RPC caller. Only the server's service_role can execute these RPCs.
create function public.register_security_login(
  p_user_id uuid, p_session_id uuid, p_device_id uuid, p_device_label text,
  p_logged_in_at timestamptz, p_email_enabled boolean,
  p_daily_limit integer, p_cooldown_hours integer
) returns setof public.security_login_events
language plpgsql security definer set search_path=public as $$
declare
  v_new boolean;
  v_event public.security_login_events;
  v_day date := (now() at time zone 'UTC')::date;
  v_used integer;
begin
  -- Serializes account device discovery, session retries and per-account cooldown.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 29173));
  if exists(select 1 from security_login_events where user_id=p_user_id and session_id=p_session_id) then
    -- Retries never acquire a second send reservation.
    return;
  end if;
  insert into security_login_devices(user_id,device_id) values(p_user_id,p_device_id) on conflict do nothing;
  v_new := found;
  insert into security_login_events(user_id,session_id,device_label,logged_in_at,is_new_device)
  values(p_user_id,p_session_id,left(p_device_label,100),p_logged_in_at,v_new) returning * into v_event;
  -- Restored old sessions are recorded, not emailed. Reservations (including
  -- failed/ambiguous sends) consume budget and cooldown: fail closed on quota.
  if v_new and p_email_enabled and p_logged_in_at between now()-interval '10 minutes' and now()+interval '1 minute'
    and p_daily_limit between 1 and 100 and p_cooldown_hours between 1 and 8760
    and not exists(select 1 from security_login_events where user_id=p_user_id
      and email_reserved_at > now()-make_interval(hours=>p_cooldown_hours)) then
    insert into security_email_daily_usage(day) values(v_day) on conflict do nothing;
    update security_email_daily_usage set reserved_count=reserved_count+1
      where day=v_day and reserved_count<p_daily_limit returning reserved_count into v_used;
    if found then
      update security_login_events set email_status='reserved',email_reserved_at=now()
        where id=v_event.id returning * into v_event;
    end if;
  end if;
  return next v_event;
end $$;
revoke all on function public.register_security_login(uuid,uuid,uuid,text,timestamptz,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.register_security_login(uuid,uuid,uuid,text,timestamptz,boolean,integer,integer) to service_role;

create function public.complete_security_login_email(p_event_id uuid,p_sent boolean) returns void
language sql security definer set search_path=public as $$
  update security_login_events set email_status=case when p_sent then 'sent' else 'failed' end
  where id=p_event_id and email_status='reserved';
$$;
revoke all on function public.complete_security_login_email(uuid,boolean) from public,anon,authenticated;
grant execute on function public.complete_security_login_email(uuid,boolean) to service_role;

create function public.read_security_login_alerts() returns void
language sql security definer set search_path=public as $$
  update security_login_events set read_at=now() where user_id=auth.uid() and read_at is null and is_new_device;
$$;
revoke all on function public.read_security_login_alerts() from public,anon;
grant execute on function public.read_security_login_alerts() to authenticated;
