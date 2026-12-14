begin;
-- Proofs never inherit room membership or a public numeric code. Only the
-- backend's restricted Better Auth connection can call these two entry points.
create table woff_private.proofs (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references woff_auth."user" on delete cascade,
 title text not null check(char_length(title) between 1 and 80),
 version integer not null default 1,
 state text not null default 'sent' check(state in ('sent','changes','approved','paused')),
 data jsonb not null,
 previous jsonb,
 review_key text unique,
 staff_key text unique not null default encode(extensions.gen_random_bytes(32),'hex'),
 feedback text,
 reviewer text,
 decided timestamptz,
 expires timestamptz not null default (now()+interval '30 days'),
 updated timestamptz not null default now(),
 bytes integer generated always as (octet_length(data::text)) stored
);
create index proofs_owner on woff_private.proofs(owner_id);
create index proofs_expiry on woff_private.proofs(expires);
-- Counts survive early closure without retaining the order or any customer information.
create table woff_private.proof_usage (
 owner_id uuid references woff_auth."user" on delete cascade,
 period text,
 used int not null,
 primary key(owner_id,period)
);
revoke all on woff_private.proofs,woff_private.proof_usage from public,anon,authenticated,service_role,woff_auth_app;
alter table woff_private.proofs enable row level security;
alter table woff_private.proof_usage enable row level security;
select cron.schedule('woff-expire-proofs','* * * * *','delete from woff_private.proofs where expires <= now()');

-- Match the room upload lock order and account for compressed design previews.
create or replace function woff_private.guard_upload_reservation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  sender_key text;
  pro boolean;
  room_used bigint;
  owner_used bigint;
  room_reserved bigint;
  owner_reserved bigint;
begin
  select creator_device_id into sender_key from public.spaces where id = new.space_id;
  if auth.uid() is null or new.user_id <> auth.uid()
    or not woff_private.can_write_room(new.space_id)
    or new.path not like (new.space_id::text || '/%') then
    raise exception 'Upload not authorized';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(sender_key, 604031));
  if not woff_private.upload_capacity_available(sender_key, new.size) then
    raise exception 'Service storage capacity reached';
  end if;

  pro := woff_private.owner_is_pro(sender_key);

  select
    coalesce(sum(a.size) filter (where e.space_id = new.space_id), 0),
    coalesce(sum(a.size), 0)
  into room_used, owner_used
  from public.spaces s
  join public.entries e on e.space_id = s.id
  join public.assets a on a.entry_id = e.id
  where s.creator_device_id = sender_key;

  select
    coalesce(sum(u.size) filter (where u.space_id = new.space_id), 0),
    coalesce(sum(u.size), 0)
  into room_reserved, owner_reserved
  from public.spaces s
  join public.upload_intents u on u.space_id = s.id
  where s.creator_device_id = sender_key
    and u.expires_at > now();

  room_used := room_used + room_reserved;
  owner_used := owner_used + owner_reserved + coalesce((select sum(bytes) from woff_private.proofs p where p.owner_id::text=sender_key and expires>now()),0);

  if room_used + new.size > (case when pro then 1073741824 else 209715200 end)
    or owner_used + new.size > (case when pro then 1073741824 else 419430400 end) then
    raise exception 'Storage quota exceeded';
  end if;

  -- Key tombstones prevent retry/upsert from replacing previously published bytes.
  insert into woff_private.object_keys(path) values (new.path);
  new.expires_at := now() + interval '30 minutes';
  return new;
end;
$$;
create or replace function public.get_sender_account()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ent public.sender_entitlements; pro boolean; used_bytes bigint;
  pending bigint; active_count integer;
begin
  if not woff_private.is_verified_sender(auth.uid()) then
    raise exception 'A verified sender account is required';
  end if;
  select * into ent from public.sender_entitlements where user_id = auth.uid();
  pro := woff_private.owner_is_pro(auth.uid()::text);
  select coalesce(sum(a.size),0) into used_bytes from public.assets a
    join public.entries e on e.id = a.entry_id join public.spaces s on s.id = e.space_id
    where s.creator_device_id = auth.uid()::text;
  select coalesce(sum(u.size),0) into pending from public.upload_intents u
    join public.spaces s on s.id = u.space_id where s.creator_device_id = auth.uid()::text
    and u.expires_at > now();
  select count(*) into active_count from public.spaces where creator_device_id = auth.uid()::text
    and is_pro and (expires_at is null or expires_at > now());
  select active_count + count(*), used_bytes + coalesce(sum(bytes),0) into active_count,used_bytes
    from woff_private.proofs where owner_id=auth.uid() and expires>now();
  return jsonb_build_object('user_id',auth.uid(),'is_pro',pro,
    'plan',case when pro then 'pro' else 'free' end,'status',coalesce(ent.status,'free'),
    'customer_id',ent.customer_id,'subscription_id',ent.subscription_id,
    'billing_capacity_reserved',ent.billing_capacity_reserved,
    'paid_through',ent.pro_until,'grace_until',ent.grace_until,
    'storage_used_bytes',used_bytes,'reserved_bytes',pending,
    'storage_limit_bytes',case when pro then 1073741824 else 419430400 end,
    'active_room_count',active_count,'active_room_limit',case when pro then 10 else 0 end);
end;
$$;
create function woff_private.check_proof_slots() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.is_pro and (tg_op='INSERT' or not old.is_pro or old.creator_device_id is distinct from new.creator_device_id) then
   perform pg_advisory_xact_lock(hashtextextended(new.creator_device_id,604031));
   if (select count(*) from woff_private.proofs where owner_id::text=new.creator_device_id and expires>now())
     + (select count(*) from public.spaces where creator_device_id=new.creator_device_id and is_pro and id<>new.id and (expires_at is null or expires_at>now())) >=10 then
     raise exception 'Active Pro room limit reached';
   end if;
 end if;
 return new;
end $$;
revoke all on function woff_private.check_proof_slots() from public,anon,authenticated;
create trigger proof_slots before insert or update of is_pro,creator_device_id on public.spaces
 for each row execute function woff_private.check_proof_slots();

create function woff_auth.proof_owner(uid uuid, op text, job uuid, expected integer, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r woff_private.proofs; paid boolean; cycle text := 'trial'; consumed integer; allowance integer;
 used_bytes bigint; active integer; until_date timestamptz; mode boolean;
begin
 if not woff_private.is_verified_sender(uid) then raise exception 'Verification required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,604031));
 select pro_until,billing_test_mode into until_date,mode from public.sender_entitlements where user_id=uid for share;
 paid:=woff_private.owner_is_pro(uid::text);
 if paid then
   cycle:=concat(case when mode then 'test:' else 'live:' end,coalesce((until_date at time zone 'UTC')::date::text,'grace'));
 end if;
 allowance:=case when paid then 20 else 3 end;
 consumed:=coalesce((select used from woff_private.proof_usage where owner_id=uid and period=cycle),0);
 select count(*),coalesce(sum(bytes),0) into active,used_bytes from woff_private.proofs where owner_id=uid and expires>now();
 active:=active+(select count(*) from public.spaces where creator_device_id=uid::text and is_pro and (expires_at>now() or expires_at is null));
 used_bytes:=used_bytes+coalesce((select sum(a.size) from public.assets a join public.entries e on a.entry_id=e.id
  join public.spaces s on e.space_id=s.id where s.creator_device_id=uid::text),0)
  +coalesce((select sum(u.size) from public.upload_intents u join public.spaces s on s.id=u.space_id
  where s.creator_device_id=uid::text and u.expires_at>now()),0);
 if op='list' then
   return jsonb_build_object('pro',paid,'used',consumed,'limit',allowance,'active',active,'bytes',used_bytes,'until',until_date,
    'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'state',state,'version',version,'expires',expires,
      'count',jsonb_array_length(data->'rows')) order by updated desc) from woff_private.proofs where owner_id=uid and expires>now()),'[]'::jsonb));
 end if;
 if op<>'create' then
   select * into r from woff_private.proofs where owner_id=uid and id=job and expires>clock_timestamp() for update;
   if not found then raise exception 'Order unavailable'; end if;
   if op<>'get' and expected is distinct from r.version then raise exception 'Version changed'; end if;
 end if;
 if op='close' then
   delete from woff_private.proofs where id=r.id;
   return '{}'::jsonb;
 elsif op='pause' and r.state<>'paused' then
   update woff_private.proofs set review_key=null,state='paused',reviewer=null,decided=null,updated=now(),
     previous=data-'art',version=version+1 where id=r.id returning * into r;
 elsif op in ('create','send') then
   if jsonb_typeof(body->'rows') is distinct from 'array' or jsonb_array_length(body->'rows') not between 2 and 50
    or octet_length(body::text)>760000 or coalesce(body->>'art','') not like 'data:image/jpeg;base64,/%'
    or nullif(trim(body->>'title'),'') is null then raise exception 'Invalid order'; end if;
   if used_bytes-coalesce(r.bytes,0)+octet_length(body::text) > greatest(used_bytes,case when paid then 1073741824 else 419430400 end)
     then raise exception 'Storage quota exceeded'; end if;
   if op='create' then
     if consumed>=allowance then raise exception 'Order allowance reached'; end if;
     if active>=10 then raise exception 'Active order limit reached'; end if;
     insert into woff_private.proof_usage values(uid,cycle,1) on conflict(owner_id,period)
      do update set used=woff_private.proof_usage.used+1;
     insert into woff_private.proofs(id,owner_id,title,data,review_key)
      values(job,uid,body->>'title',body,encode(extensions.gen_random_bytes(32),'hex')) returning * into r;
   else
     if r.state<>'paused' or r.title<>body->>'title' then raise exception 'Pause before revising'; end if;
     update woff_private.proofs set data=body,state='sent',review_key=encode(extensions.gen_random_bytes(32),'hex'),
       feedback=null,updated=now() where id=r.id returning * into r;
   end if;
 elsif op='export' then
   if r.state<>'approved' then raise exception 'Printing on hold'; end if;
 elsif op<>'get' then raise exception 'Invalid operation';
 end if;
 return to_jsonb(r)-'owner_id'-'bytes';
end $$;

create function woff_auth.proof_guest(secret text, op text, expected integer, response text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r woff_private.proofs;
begin
 if op='status' then
   select * into r from woff_private.proofs where staff_key=secret and expires>now();
   return jsonb_build_object('ready',coalesce(r.version=expected and r.state='approved',false),'version',r.version,'id',r.id);
 end if;
 select * into r from woff_private.proofs where review_key=secret for update;
 if not found or r.expires<=clock_timestamp() then raise exception 'Review unavailable'; end if;
 if op in ('approve','changes') then
   if r.state<>'sent' or expected is distinct from r.version then raise exception 'Review closed'; end if;
   if coalesce(char_length(trim(response)),0) not between 1 and (case when op='approve' then 64 else 500 end)
      then raise exception 'Invalid response'; end if;
   update woff_private.proofs set state=case when op='approve' then 'approved' else 'changes' end,
    feedback=case when op='changes' then trim(response) end,reviewer=case when op='approve' then trim(response) end,
    decided=clock_timestamp(),updated=clock_timestamp() where id=r.id returning * into r;
 elsif op<>'review' then raise exception 'Invalid operation'; end if;
 return to_jsonb(r)-'owner_id'-'staff_key'-'review_key'-'bytes';
end $$;
revoke all on function woff_auth.proof_guest(text,text,integer,text),woff_auth.proof_owner(uuid,text,uuid,integer,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function woff_auth.proof_guest(text,text,integer,text),woff_auth.proof_owner(uuid,text,uuid,integer,jsonb) to woff_auth_app;
commit;
