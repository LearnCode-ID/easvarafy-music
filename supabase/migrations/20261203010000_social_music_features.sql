-- Private collaboration, monthly archives and invite-only listening rooms.
-- No public profile/playlist visibility changes, no Realtime publication needed.
begin;
create table public.playlist_collaborators (
 owner_id uuid not null, playlist_id text not null, user_id uuid not null references public.profiles(id) on delete cascade,
 joined_at timestamptz not null default now(), primary key(owner_id,playlist_id,user_id),
 foreign key(owner_id,playlist_id) references public.user_playlists(user_id,id) on delete cascade
);
create table public.playlist_collab_invites (
 owner_id uuid not null, playlist_id text not null, token_hash text not null unique, expires_at timestamptz not null,
 primary key(owner_id,playlist_id), foreign key(owner_id,playlist_id) references public.user_playlists(user_id,id) on delete cascade
);
create table public.wrapped_archives (
 user_id uuid not null references public.profiles(id) on delete cascade, month_key text not null check(month_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 events jsonb not null check(jsonb_typeof(events)='array' and jsonb_array_length(events)<=600 and octet_length(events::text)<=3000000),
 created_at timestamptz not null default now(), deleted_at timestamptz, primary key(user_id,month_key)
);
create table public.listening_rooms (
 id uuid primary key default gen_random_uuid(), host_id uuid not null references public.profiles(id) on delete cascade,
 title text not null check(length(title) between 1 and 80), token_hash text not null unique,
 queue jsonb not null default '[]' check(jsonb_typeof(queue)='array' and jsonb_array_length(queue)<=100 and octet_length(queue::text)<=1000000),
 track_index integer not null default 0 check(track_index>=0), position_seconds numeric not null default 0 check(position_seconds between 0 and 86400),
 playing boolean not null default false, revision integer not null default 1, updated_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '24 hours', created_at timestamptz not null default now(), ended boolean not null default false
);
create table public.listening_room_members (
 room_id uuid not null references public.listening_rooms(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
 joined_at timestamptz not null default now(), primary key(room_id,user_id)
);
create index playlist_collaborators_member_idx on public.playlist_collaborators(user_id);
create index listening_room_members_user_idx on public.listening_room_members(user_id);
create index listening_rooms_host_created_idx on public.listening_rooms(host_id,created_at);
alter table public.playlist_collaborators enable row level security;
alter table public.playlist_collab_invites enable row level security;
alter table public.wrapped_archives enable row level security;
alter table public.listening_rooms enable row level security;
alter table public.listening_room_members enable row level security;
revoke all on public.playlist_collaborators,public.playlist_collab_invites,public.wrapped_archives,public.listening_rooms,public.listening_room_members from public,anon,authenticated;
-- All access is via explicit capability-checked RPC. No recursive member RLS.
create function public.music_valid_tracks(p_tracks jsonb,p_limit integer) returns boolean language sql immutable set search_path=public,pg_temp as $$
 select case when jsonb_typeof(p_tracks) is distinct from 'array' then false else
 jsonb_array_length(p_tracks)<=p_limit and octet_length(p_tracks::text)<=1000000 and not exists(
 select 1 from jsonb_array_elements(p_tracks) t where jsonb_typeof(t) is distinct from 'object'
 or coalesce(t->>'videoId','') !~ '^[A-Za-z0-9_-]{1,128}$' or coalesce(length(t->>'title'),0) not between 1 and 500
 or jsonb_typeof(t->'title') is distinct from 'string' or jsonb_typeof(t->'artist') is distinct from 'string'
 or (t ? 'duration' and jsonb_typeof(t->'duration') not in ('null','number'))
 or case when jsonb_typeof(t->'duration')='number' then (t->>'duration')::numeric not between 0 and 86400 else false end
 or (t ? 'artists' and jsonb_typeof(t->'artists') is distinct from 'array')
 or (t ? 'thumbnail' and jsonb_typeof(t->'thumbnail') is distinct from 'string')
 or coalesce(length(t->>'artist'),0)>300 or coalesce(t->>'provider','youtube')<>'youtube'
 or coalesce(t->>'type','') not in ('SONG','VIDEO') or octet_length(t::text)>15000) end
$$;
revoke all on function public.music_valid_tracks(jsonb,integer) from public,anon,authenticated;

-- Never let a participant inject arbitrary album/artist objects into another
-- participant's trusted player metadata. Preserve only bounded catalogue fields.
create function public.music_clean_tracks(p_tracks jsonb) returns jsonb language sql immutable set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'provider','youtube','videoId',t->>'videoId','title',t->>'title','artist',t->>'artist','type',t->>'type',
  'duration',case when jsonb_typeof(t->'duration')='number' then t->'duration' else 'null'::jsonb end,
  'thumbnail',case when length(t->>'thumbnail')<=2000 and t->>'thumbnail' like 'https://%' then t->>'thumbnail' else '' end,
  'available',case when t->'available'='false'::jsonb then false else true end,
  'artists',coalesce((select jsonb_agg(jsonb_build_object('name',left(a->>'name',200),'artistId',case when jsonb_typeof(a->'artistId')='string' and length(a->>'artistId')<=128 then a->>'artistId' else null end)) from (select a from jsonb_array_elements(coalesce(t->'artists','[]'::jsonb)) a where jsonb_typeof(a->'name')='string' limit 10) x),'[]'::jsonb)
 ) order by n),'[]'::jsonb) from jsonb_array_elements(p_tracks) with ordinality x(t,n)
$$;
revoke all on function public.music_clean_tracks(jsonb) from public,anon,authenticated;

create function public.social_music(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); o uuid; pid text; token text; pl public.user_playlists; room public.listening_rooms;
 rid uuid; v_tracks jsonb; result jsonb; mk text; start_at timestamptz; finish_at timestamptz; member uuid;
begin
 if u is null or not public.social_user_available(u) then raise exception 'Masuk dengan akun aktif diperlukan' using errcode='42501';end if;
 if octet_length(p_data::text)>1100000 then raise exception 'Permintaan terlalu besar';end if;
 if p_action like 'collab_%' then
  if p_action='collab_list' then
   return coalesce((select jsonb_agg(jsonb_build_object('owner_id',p.user_id,'id',p.id,'name',p.name)) from user_playlists p join playlist_collaborators c on c.owner_id=p.user_id and c.playlist_id=p.id where c.user_id=u and public.social_user_available(p.user_id)),'[]'::jsonb);
  end if;
  o:=(p_data->>'owner')::uuid;pid:=p_data->>'id';
  select * into pl from user_playlists where user_id=o and id=pid for update;
  if not found or not public.social_user_available(o) then raise exception 'Playlist tidak tersedia' using errcode='42501';end if;
  if p_action='collab_invite' then
   if u<>o then raise exception 'Hanya pemilik' using errcode='42501';end if;
   token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
   insert into playlist_collab_invites values(o,pid,encode(sha256(convert_to(token,'UTF8')),'hex'),now()+interval '7 days')
   on conflict(owner_id,playlist_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at;
   return jsonb_build_object('code',token,'expires_at',now()+interval '7 days');
  end if;
  if p_action='collab_join' then
   if not exists(select 1 from playlist_collab_invites where owner_id=o and playlist_id=pid and expires_at>now() and token_hash=encode(sha256(convert_to(coalesce(p_data->>'code',''),'UTF8')),'hex')) then raise exception 'Undangan tidak valid atau kedaluwarsa' using errcode='42501';end if;
   if (select count(*) from playlist_collaborators where owner_id=o and playlist_id=pid)>=20 and not exists(select 1 from playlist_collaborators where owner_id=o and playlist_id=pid and user_id=u) then raise exception 'Maksimal 20 kolaborator';end if;
   if u<>o then insert into playlist_collaborators values(o,pid,u,now()) on conflict do nothing;end if;
   return jsonb_build_object('joined',true);
  end if;
  if u<>o and not exists(select 1 from playlist_collaborators where owner_id=o and playlist_id=pid and user_id=u) then raise exception 'Bukan kolaborator atau akses dicabut' using errcode='42501';end if;
  if p_action='collab_get' then
   return jsonb_build_object('playlist',to_jsonb(pl),'members',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.name,'Pendengar'))) from playlist_collaborators c join profiles p on p.id=c.user_id where owner_id=o and playlist_id=pid),'[]'::jsonb));
  elsif p_action='collab_revoke' then
   if u<>o then raise exception 'Hanya pemilik' using errcode='42501';end if;
   delete from playlist_collab_invites where owner_id=o and playlist_id=pid;return '{"revoked":true}'::jsonb;
  elsif p_action='collab_remove' then
   member:=(p_data->>'member')::uuid;
   if u<>o and u<>member then raise exception 'Hanya pemilik atau akun sendiri' using errcode='42501';end if;
   delete from playlist_collaborators where owner_id=o and playlist_id=pid and user_id=member;
   if u=o then delete from playlist_collab_invites where owner_id=o and playlist_id=pid;end if;return '{"removed":true}'::jsonb;
  elsif p_action='collab_add' then
   if pl.version is distinct from (p_data->>'version')::integer then raise exception 'Playlist berubah. Muat ulang.' using errcode='40001';end if;
   v_tracks:=p_data->'tracks';if not public.music_valid_tracks(v_tracks,50) then raise exception 'Lagu tidak valid';end if;
   v_tracks:=public.music_clean_tracks(v_tracks);
   -- Skip only incoming duplicates. Never silently clean up existing entries.
   select pl.tracks||coalesce(jsonb_agg(t order by n),'[]'::jsonb) into v_tracks from (
    select distinct on (coalesce(t->>'provider','youtube'),t->>'videoId') t,n
    from jsonb_array_elements(v_tracks) with ordinality x(t,n)
    where not exists(select 1 from jsonb_array_elements(pl.tracks) old where coalesce(old->>'provider','youtube')=coalesce(t->>'provider','youtube') and old->>'videoId'=t->>'videoId')
    order by coalesce(t->>'provider','youtube'),t->>'videoId',n) s;
   if jsonb_array_length(v_tracks)>2000 then raise exception 'Playlist penuh';end if;
   update user_playlists set tracks=v_tracks,version=version+1,updated_at=now() where user_id=o and id=pid returning * into pl;
   return to_jsonb(pl);
  end if;
 elsif p_action like 'archive_%' then
  mk:=p_data->>'month';
  if p_action='archive_list' then return coalesce((select jsonb_agg(jsonb_build_object('month',month_key,'created_at',created_at) order by month_key desc) from wrapped_archives where user_id=u and deleted_at is null),'[]'::jsonb);end if;
  if mk !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or mk is null then raise exception 'Bulan tidak valid';end if;
  if p_action='archive_save' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,2));
   if mk>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM') then raise exception 'Bulan belum selesai';end if;
   if exists(select 1 from wrapped_archives where user_id=u and month_key=mk and deleted_at is null) then return '{"saved":true}'::jsonb;end if;
   -- A deletion tombstone prevents another device's automatic recorder from restoring a deleted archive.
   if p_data->>'automatic'='true' and exists(select 1 from wrapped_archives where user_id=u and month_key=mk and deleted_at is not null) then return '{"saved":false}'::jsonb;end if;
   if (select count(*) from wrapped_archives where user_id=u and deleted_at is null)>=60 then raise exception 'Arsip penuh. Hapus arsip lama terlebih dahulu.';end if;
   start_at:=((mk||'-01')::date::timestamp at time zone 'Asia/Jakarta');
   finish_at:=(((mk||'-01')::date+interval '1 month') at time zone 'Asia/Jakarta');
   select coalesce(jsonb_agg(e),'[]'::jsonb) into v_tracks from recommendation_tastes r,jsonb_array_elements(r.events) e
   where r.user_id=u and r.enabled and (e->>'at')::numeric>=extract(epoch from start_at-interval '1 day')*1000 and (e->>'at')::numeric<extract(epoch from finish_at)*1000;
   if not exists(select 1 from jsonb_array_elements(v_tracks) e where e->>'kind' in ('listen','complete') and (e->>'at')::numeric>=extract(epoch from start_at)*1000) then raise exception 'Tidak ada aktivitas tersimpan untuk bulan ini';end if;
   insert into wrapped_archives(user_id,month_key,events) values(u,mk,v_tracks) on conflict(user_id,month_key) do update set events=excluded.events,created_at=now(),deleted_at=null where wrapped_archives.deleted_at is not null;return '{"saved":true}'::jsonb;
  elsif p_action='archive_get' then
   select jsonb_build_object('month',month_key,'events',events,'created_at',created_at) into result from wrapped_archives where user_id=u and month_key=mk and deleted_at is null;
   if result is null then raise exception 'Arsip tidak ditemukan';end if;return result;
  elsif p_action='archive_delete' then perform pg_advisory_xact_lock(hashtextextended(u::text,2));update wrapped_archives set events='[]',deleted_at=now() where user_id=u and month_key=mk;return '{"deleted":true}'::jsonb;end if;
 elsif p_action like 'party_%' then
  if p_action='party_list' then return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'host_id',r.host_id)) from listening_rooms r join listening_room_members m on r.id=m.room_id where m.user_id=u and not r.ended and r.expires_at>now() and public.social_user_available(r.host_id)),'[]'::jsonb);end if;
  if p_action='party_create' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,1));
   if (select count(*) from listening_rooms where host_id=u and not ended and expires_at>now())>=3 then raise exception 'Maksimal 3 ruang aktif';end if;
   if (select count(*) from listening_rooms where host_id=u and created_at>now()-interval '1 day')>=20 then raise exception 'Batas 20 ruang per hari tercapai';end if;
   delete from listening_rooms where host_id=u and expires_at<now()-interval '7 days';
   v_tracks:=coalesce(p_data->'queue','[]'::jsonb);if not public.music_valid_tracks(v_tracks,100) then raise exception 'Antrean tidak valid';end if;
   v_tracks:=public.music_clean_tracks(v_tracks);
   token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
   insert into listening_rooms(host_id,title,token_hash,queue) values(u,left(coalesce(nullif(trim(p_data->>'title'),''),'Dengar bareng'),80),encode(sha256(convert_to(token,'UTF8')),'hex'),v_tracks) returning * into room;
   insert into listening_room_members values(room.id,u,now());return jsonb_build_object('id',room.id,'code',token);
  end if;
  if p_action='party_join' then
   select * into room from listening_rooms where token_hash=encode(sha256(convert_to(coalesce(p_data->>'code',''),'UTF8')),'hex') for update;
   if not found or room.ended or room.expires_at<=now() or not public.social_user_available(room.host_id) then raise exception 'Undangan ruang tidak berlaku' using errcode='42501';end if;
   if (select count(*) from listening_room_members where room_id=room.id)>=25 and not exists(select 1 from listening_room_members where room_id=room.id and user_id=u) then raise exception 'Ruang penuh';end if;
   insert into listening_room_members values(room.id,u,now()) on conflict do nothing;return jsonb_build_object('id',room.id);
  end if;
  rid:=(p_data->>'id')::uuid;select * into room from listening_rooms where id=rid for update;
  if not found or not exists(select 1 from listening_room_members where room_id=rid and user_id=u) or not public.social_user_available(room.host_id) then raise exception 'Ruang tidak tersedia atau akses dicabut' using errcode='42501';end if;
  if p_action='party_get' then return (to_jsonb(room)-'token_hash')||jsonb_build_object('server_now',now(),'members',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.name,'Pendengar'))) from listening_room_members m join profiles p on p.id=m.user_id where m.room_id=rid),'[]'::jsonb));end if;
  if p_action='party_leave' then
   if u=room.host_id then update listening_rooms set ended=true,playing=false,revision=revision+1 where id=rid;else delete from listening_room_members where room_id=rid and user_id=u;end if;return '{"left":true}'::jsonb;
  end if;
  if room.ended or room.expires_at<=now() then raise exception 'Ruang sudah berakhir';end if;
  if p_action in ('party_control','party_invite','party_kick') and u<>room.host_id then raise exception 'Hanya host' using errcode='42501';end if;
  if p_action='party_invite' then
   token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');update listening_rooms set token_hash=encode(sha256(convert_to(token,'UTF8')),'hex') where id=rid;return jsonb_build_object('code',token);
  elsif p_action='party_kick' then
   member:=(p_data->>'member')::uuid;if member=room.host_id then raise exception 'Host tidak bisa dikeluarkan';end if;
   delete from listening_room_members where room_id=rid and user_id=member;
   -- Rotate invite so a removed member cannot reuse the old link.
   update listening_rooms set token_hash=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex') where id=rid;return '{"removed":true}'::jsonb;
  elsif p_action='party_append' then
   v_tracks:=p_data->'tracks';if not public.music_valid_tracks(v_tracks,10) or jsonb_array_length(room.queue||v_tracks)>100 then raise exception 'Antrean penuh atau lagu tidak valid';end if;
   v_tracks:=public.music_clean_tracks(v_tracks);
   update listening_rooms set queue=queue||v_tracks,revision=revision+1 where id=rid;return '{"saved":true}'::jsonb;
  elsif p_action='party_control' then
   if room.revision is distinct from (p_data->>'revision')::integer then raise exception 'Ruang berubah. Coba lagi.' using errcode='40001';end if;
   if (p_data->>'index')::integer is null or (p_data->>'index')::integer<0 or (p_data->>'index')::integer>=jsonb_array_length(room.queue) or (p_data->>'position')::numeric is null or (p_data->>'position')::numeric not between 0 and 86400 or jsonb_typeof(p_data->'playing') is distinct from 'boolean' then raise exception 'Posisi tidak valid';end if;
   update listening_rooms set track_index=(p_data->>'index')::integer,position_seconds=(p_data->>'position')::numeric,playing=(p_data->>'playing')::boolean,updated_at=now(),revision=revision+1 where id=rid;return '{"saved":true}'::jsonb;
  end if;
 end if;
 raise exception 'Aksi tidak dikenal';
end $$;
revoke all on function public.social_music(text,jsonb) from public,anon;
grant execute on function public.social_music(text,jsonb) to authenticated;
commit;
