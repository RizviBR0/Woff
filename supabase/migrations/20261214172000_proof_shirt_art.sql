begin;
-- Keep both sides inside art so a pause still discards all previous images
-- and the existing order byte quota includes both compressed textures.
create function woff_private.valid_proof_art(art jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare p jsonb;
begin
 if jsonb_typeof(art)='string' then
   return (art #>> '{}') like 'data:image/jpeg;base64,/%';
 end if;
 if jsonb_typeof(art) is distinct from 'object' or coalesce(art->>'color','') !~ '^#[0-9a-fA-F]{6}$'
    or not (art ?& array['front','back']) or (art->'front'='null' and art->'back'='null') then
   return false;
 end if;
 foreach p in array array[art->'front',art->'back'] loop
   if p='null' then continue; end if;
   if jsonb_typeof(p) is distinct from 'object'
     or length(p->>'src')>345000
     or coalesce(p->>'src','') !~ '^data:image/(webp;base64,UklGR|png;base64,iVBORw0KGgo)'
     or jsonb_typeof(p->'x') is distinct from 'number'
     or jsonb_typeof(p->'y') is distinct from 'number'
     or jsonb_typeof(p->'size') is distinct from 'number'
     or jsonb_typeof(p->'ratio') is distinct from 'number'
     or (p->>'size')::numeric not between 0.16 and 1.23
     or (p->>'ratio')::numeric<=0
     or abs((p->>'x')::numeric)>0.615 or (p->>'y')::numeric not between -0.94 and 1.30
   then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function woff_private.valid_proof_art(jsonb) from public,anon,authenticated,service_role;

-- Preserve the existing function's grants and approval / quota invariants.
create or replace function woff_auth.proof_owner(uid uuid, op text, job uuid, expected integer, body jsonb)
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
    or octet_length(body::text)>760000 or not woff_private.valid_proof_art(body->'art')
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

commit;
