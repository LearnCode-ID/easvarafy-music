-- Optional human-readable invitation codes. QR can also encode the original
-- 64-hex capability, so camera/image scanning works without a QR service.
begin;
create table public.listening_room_codes(
 room_id uuid primary key references public.listening_rooms(id) on delete cascade,
 code_hash text not null unique, token_hash text not null, expires_at timestamptz not null
);
create table public.listening_code_attempts(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 window_start timestamptz not null default now(), attempts integer not null default 0
);
alter table public.listening_room_codes enable row level security;
alter table public.listening_code_attempts enable row level security;
revoke all on public.listening_room_codes,public.listening_code_attempts from public,anon,authenticated;
create function public.party_invitation(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();r public.listening_rooms;code text;w public.listening_code_attempts;
begin
 if u is null or not public.social_user_available(u) then raise exception 'Masuk dengan akun aktif diperlukan' using errcode='42501';end if;
 if p_action not in ('issue','join') or p_action is null or octet_length(p_data::text)>2000 then raise exception 'Permintaan tidak valid';end if;
 -- Return denials so wrong guesses do not roll back the attempt counter.
 insert into listening_code_attempts(user_id) values(u) on conflict do nothing;
 select * into w from listening_code_attempts where user_id=u for update;
 if w.window_start<now()-interval '1 minute' then w.window_start:=now();w.attempts:=0;end if;
 update listening_code_attempts set window_start=w.window_start,attempts=w.attempts+1 where user_id=u;
 if w.attempts>=10 then return jsonb_build_object('error','Terlalu banyak percobaan. Tunggu satu menit.');end if;
 if p_action='issue' then
  select * into r from listening_rooms where id=(p_data->>'id')::uuid for update;
  if not found or r.host_id<>u or r.ended or r.expires_at<=now() then return jsonb_build_object('error','Hanya host ruang aktif yang dapat membuat kode.');end if;
  code:=upper(substr(encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'),1,16));
  insert into listening_room_codes values(r.id,encode(sha256(convert_to(code,'UTF8')),'hex'),r.token_hash,least(r.expires_at,now()+interval '2 hours'))
  on conflict(room_id) do update set code_hash=excluded.code_hash,token_hash=excluded.token_hash,expires_at=excluded.expires_at;
  return jsonb_build_object('code',code,'expires_at',least(r.expires_at,now()+interval '2 hours'));
 end if;
 code:=upper(regexp_replace(coalesce(p_data->>'code',''),'[[:space:]-]','','g'));
 if code !~ '^[A-F0-9]{16}$' then return jsonb_build_object('error','Kode tidak valid atau kedaluwarsa.');end if;
 select lr.* into r from listening_rooms lr join listening_room_codes c on c.room_id=lr.id
 where c.code_hash=encode(sha256(convert_to(code,'UTF8')),'hex') and c.token_hash=lr.token_hash and c.expires_at>now() for update of lr;
 if not found or r.ended or r.expires_at<=now() or not public.social_user_available(r.host_id) then return jsonb_build_object('error','Kode tidak valid atau kedaluwarsa.');end if;
 if (select count(*) from listening_room_members where room_id=r.id)>=25 and not exists(select 1 from listening_room_members where room_id=r.id and user_id=u) then return jsonb_build_object('error','Ruang penuh.');end if;
 insert into listening_room_members values(r.id,u,now()) on conflict do nothing;
 return jsonb_build_object('id',r.id);
end $$;
revoke all on function public.party_invitation(text,jsonb) from public,anon;
grant execute on function public.party_invitation(text,jsonb) to authenticated;
commit;
