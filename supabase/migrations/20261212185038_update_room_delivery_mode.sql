create or replace function public.update_room_settings(
  p_space_id uuid,
  p_name text,
  p_welcome_text text,
  p_delivery_mode text,
  p_retention_days integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  room public.spaces;
  active_count integer;
  delivery_only boolean := p_name is null and p_welcome_text is null and p_retention_days is null;
begin
  if auth.uid() is null then raise exception 'Room owner required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,604031));
  select * into room from public.spaces where id = p_space_id for update;
  if room.creator_device_id is distinct from auth.uid()::text
    or not woff_private.room_active(p_space_id) then raise exception 'Room owner required'; end if;
  if not woff_private.owner_is_pro(auth.uid()::text) then raise exception 'Pro is required'; end if;
  if p_delivery_mode is null or p_delivery_mode not in ('collaborative','read_only') then
    raise exception 'Invalid room settings';
  end if;

  if not delivery_only then
    if p_name is null or char_length(p_name) > 120 or p_welcome_text is null
      or char_length(p_welcome_text) > 5000 or p_retention_days is null
      or p_retention_days not in (7,30) then raise exception 'Invalid room settings'; end if;
    select count(*) into active_count from public.spaces where creator_device_id = auth.uid()::text
      and is_pro and woff_private.room_active(id) and id <> p_space_id;
    if active_count >= 10 then raise exception 'Active Pro room limit reached'; end if;
  end if;

  if p_delivery_mode = 'collaborative' and room.delivery_mode = 'read_only' then
    -- Joining by code or address follows the room mode. Invitations can carry a
    -- narrower grant, so only update current memberships issued without a link.
    update public.space_members m set can_write = true
      where m.space_id = room.id and m.invitation_id is null
        and m.access_version = room.access_version and not m.can_write
        and (m.grant_expires_at is null or m.grant_expires_at > now());
  end if;

  if delivery_only then
    update public.spaces set delivery_mode = p_delivery_mode,
      allow_public_post = p_delivery_mode = 'collaborative'
      where id = room.id returning * into room;
  else
    -- Time limits and joining by code have a separate owner RPC.
    update public.spaces set name = p_name,title = p_name,welcome_text = p_welcome_text,
      delivery_mode = p_delivery_mode,allow_public_post = p_delivery_mode = 'collaborative',
      retention_days = p_retention_days,is_pro = true
      where id = room.id returning * into room;
  end if;
  return jsonb_build_object('space',to_jsonb(room) - 'owner_recovery_hash');
end;
$$;
