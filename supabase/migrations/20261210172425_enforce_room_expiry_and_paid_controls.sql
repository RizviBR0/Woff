begin;

alter table public.spaces
  alter column expires_at set default (now() + interval '48 hours'),
  alter column expiry_mode set default 'fixed';

-- Rooms already available to Free owners get up to 48 hours from rollout.
-- Preserve earlier deadlines and keep independently timed invitations intact.
with changed_rooms as (
  update public.spaces s
    set expires_at = least(s.expires_at, now() + interval '48 hours'), expiry_mode = 'fixed'
  where (s.expires_at is null or s.expires_at > now())
    and (s.expiry_mode <> 'fixed' or s.expires_at is null or s.expires_at > now() + interval '48 hours')
    and not woff_private.owner_is_pro(s.creator_device_id)
  returning s.id, s.expires_at
), changed_invitations as (
  update public.room_invitations i set expires_at = s.expires_at
  from changed_rooms s
  where i.space_id = s.id and i.uses_room_expiry and i.revoked_at is null
  returning i.id, i.expires_at
)
update public.space_members m set grant_expires_at = i.expires_at
from changed_invitations i where m.invitation_id = i.id;

create or replace function public.create_space(p_display_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare room public.spaces; candidate text; tries integer := 0; recovery_key text; invitation jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.consume_rate_limit('create_space',5,60) then raise exception 'Too many rooms created'; end if;
  loop
    tries := tries + 1;
    if tries > 30 then raise exception 'Unable to allocate a room code'; end if;
    candidate := public.random_room_code();
    begin
      recovery_key := upper(encode(extensions.gen_random_bytes(16),'hex'));
      insert into public.spaces(slug,creator_device_id,visibility,allow_public_post,is_pro,
        code_enabled,owner_recovery_hash,secure_invites)
      values(candidate,auth.uid()::text,'unlisted',true,false,true,
        extensions.digest(recovery_key,'sha256'),true) returning * into room;
      insert into woff_private.room_code_history(slug,space_id) values(candidate,room.id);
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  insert into public.space_members(space_id,user_id,display_name)
    values(room.id,auth.uid(),case when char_length(trim(coalesce(p_display_name,''))) < 2
      then 'Anonymous' else left(trim(p_display_name),40) end);
  invitation := public.create_room_invitation(room.id,true,null);
  return jsonb_build_object('space',woff_private.room_payload(room),'recovery_key',recovery_key,
    'invite_token',invitation->>'token','invitation_id',invitation->>'id');
end;
$$;

create or replace function public.set_room_access(p_space_id uuid, p_code_enabled boolean,
  p_expires_at timestamptz, p_update_expiry boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare room public.spaces;
begin
  if auth.uid() is null or p_code_enabled is null or p_update_expiry is null then
    raise exception 'Room owner required';
  end if;
  if not public.consume_rate_limit('room_access',30,60) then raise exception 'Too many room changes'; end if;
  select * into room from public.spaces where id = p_space_id for update;
  if room.creator_device_id is distinct from auth.uid()::text or room.expires_at <= clock_timestamp() then
    raise exception 'Room owner required';
  end if;
  if p_update_expiry then
    if not woff_private.owner_is_pro(auth.uid()::text) then
      raise exception 'Pro is required to change a room time limit';
    end if;
    if p_expires_at is not null and (not isfinite(p_expires_at) or p_expires_at <= clock_timestamp()) then
      raise exception 'Choose a future time limit';
    end if;
  end if;
  update public.spaces set code_enabled = p_code_enabled, pairing_expires_at = null,
    expires_at = case when p_update_expiry then p_expires_at else expires_at end,
    expiry_mode = case when not p_update_expiry then expiry_mode
      when p_expires_at is null then 'none' else 'fixed' end
    where id = room.id returning * into room;
  if p_update_expiry then
    update public.room_invitations set expires_at = room.expires_at
      where space_id = room.id and uses_room_expiry and revoked_at is null;
    update public.space_members m set grant_expires_at = room.expires_at
      from public.room_invitations i where m.invitation_id = i.id and i.space_id = room.id
      and i.uses_room_expiry and i.revoked_at is null;
  end if;
  return woff_private.room_payload(room);
end;
$$;

create or replace function public.rotate_room_code(p_space_id uuid, p_slug text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare room public.spaces; candidate text; requested text := lower(trim(p_slug)); tries integer := 0;
begin
  if auth.uid() is null then raise exception 'Room owner required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,604031));
  if p_slug is not null and not woff_private.valid_room_slug(requested) then
    raise exception 'Use a four-digit room code or a valid custom room URL';
  end if;
  if not public.consume_rate_limit('room_code',10,3600) then raise exception 'Too many code changes'; end if;
  select * into room from public.spaces where id = p_space_id for update;
  if room.creator_device_id is distinct from auth.uid()::text or room.expires_at <= clock_timestamp() then
    raise exception 'Room owner required';
  end if;
  if requested = room.slug then return woff_private.room_payload(room); end if;
  if requested is not null and not woff_private.owner_is_pro(auth.uid()::text) then
    raise exception 'Pro is required for custom room codes and URLs';
  end if;
  loop
    tries := tries + 1;
    if tries > 30 then raise exception 'Unable to allocate a room code'; end if;
    candidate := coalesce(requested,public.random_room_code());
    if candidate = room.slug then continue; end if;
    begin
      insert into woff_private.room_code_history(slug,space_id) values(candidate,room.id)
        on conflict(slug) do nothing;
      if exists(select 1 from woff_private.room_code_history where slug = candidate and space_id <> room.id) then
        raise unique_violation;
      end if;
      update public.spaces set slug = candidate where id = room.id returning * into room;
      exit;
    exception when unique_violation then
      if requested is not null then raise exception 'That room code or URL is already in use'; end if;
    end;
  end loop;
  return woff_private.room_payload(room);
end;
$$;

-- Serialize completed uploads with room deletion and reservation cancellation.
-- Storage lists only committed objects, so finishing after a cleanup sweep could
-- otherwise leave an object behind. Lock the room before its upload reservation.
create or replace function woff_private.validate_completed_storage_object()
returns trigger language plpgsql security definer set search_path = '' as $$
declare reservation public.upload_intents; room_deadline timestamptz; actual_size bigint;
begin
  if new.bucket_id <> 'files' then return new; end if;
  if tg_op = 'UPDATE' and (new.name <> old.name or new.bucket_id <> old.bucket_id) then
    raise exception 'Object keys are immutable';
  end if;
  if new.metadata->>'size' is null then return new; end if;
  actual_size := (new.metadata->>'size')::bigint;
  select * into reservation from public.upload_intents where path = new.name;
  if found then
    select s.expires_at into room_deadline from public.spaces s where s.id = reservation.space_id for key share;
    if not found then raise exception 'Completed object differs from its active reservation'; end if;
    select * into reservation from public.upload_intents where path = new.name for key share;
    if not found or reservation.expires_at <= clock_timestamp() or room_deadline <= clock_timestamp()
      or actual_size <> reservation.size or new.owner_id is distinct from reservation.user_id::text then
      raise exception 'Completed object differs from its active reservation';
    end if;
  elsif exists(select 1 from public.assets where bucket_key = new.name) then
    if exists(select 1 from public.assets where bucket_key = new.name and size <> actual_size) then
      raise exception 'Published object size is immutable';
    end if;
  elsif exists(select 1 from woff_private.object_keys where path = new.name) then
    raise exception 'Object key was already used or cancelled';
  end if;
  return new;
end;
$$;

create or replace function public.cleanup_expired_spaces()
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  with due as (
    select id from public.spaces where expires_at <= now()
    order by expires_at, id limit 200 for update skip locked
  )
  delete from public.spaces s using due where s.id = due.id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

-- Move abandoned uploads into the same durable object queue as deleted assets.
-- This commits before any Storage removal and leaves concurrent completions for
-- the next sweep instead of losing their cleanup path.
create function public.queue_expired_uploads()
returns integer language plpgsql security definer set search_path = '' as $$
declare queued integer;
begin
  with due as (
    select path from public.upload_intents where expires_at <= now()
    order by expires_at, path limit 1000 for update skip locked
  ), removed as (
    delete from public.upload_intents i using due where i.path = due.path returning i.path
  )
  insert into public.deleted_storage_keys(bucket_key) select path from removed;
  get diagnostics queued = row_count;
  return queued;
end;
$$;

revoke all on function public.queue_expired_uploads() from public, anon, authenticated;
grant execute on function public.queue_expired_uploads() to service_role;

create or replace function public.invoke_extension_storage_cleanup()
returns bigint language plpgsql security definer set search_path = '' as $$
declare project_url text; cleanup_secret text;
begin
  if not exists (select 1 from public.spaces where expires_at <= now())
    and not exists (select 1 from public.entries where expires_at <= now())
    and not exists (select 1 from public.deleted_spaces_queue)
    and not exists (select 1 from public.deleted_storage_keys)
    and not exists (select 1 from public.upload_intents where expires_at <= now()) then
    return null;
  end if;

  select decrypted_secret into project_url from vault.decrypted_secrets where name = 'woff_project_url' limit 1;
  select decrypted_secret into cleanup_secret from vault.decrypted_secrets where name = 'woff_extension_cleanup_secret' limit 1;
  if nullif(project_url, '') is null or nullif(cleanup_secret, '') is null then
    raise exception 'Storage cleanup Vault secrets are not configured';
  end if;

  return net.http_post(
    url := rtrim(project_url, '/') || '/functions/v1/cleanup-expired-files',
    headers := jsonb_build_object('Content-Type','application/json','x-woff-cleanup-secret',cleanup_secret),
    body := jsonb_build_object('source','supabase_cron'),
    timeout_milliseconds := 30000
  );
end;
$$;

select cron.unschedule(jobid) from cron.job where jobname in (
  'woff-expire-spaces-hourly', 'woff-expire-spaces', 'woff-clean-extension-storage'
);
select cron.schedule('woff-expire-spaces', '* * * * *', 'select public.cleanup_expired_spaces();');
select cron.schedule('woff-clean-extension-storage', '* * * * *', 'select public.invoke_extension_storage_cleanup();');

commit;
