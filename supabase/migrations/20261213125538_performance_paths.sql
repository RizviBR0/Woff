begin;

-- Same payload and locked legacy entry filter as open_space, without joining
-- again. A renamed room can only be read through its original membership.
create function woff_private.member_snapshot(p_space_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('space', woff_private.room_payload(s), 'entries', (
    select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at, e.id), '[]'::jsonb)
    from public.entries e
    where e.space_id = s.id and (e.expires_at is null or e.expires_at > now())
      and not (coalesce(e.meta @> '{"is_locked":true}', false)
        and coalesce(e.meta ? 'content', false)
        and e.created_by_device_id is distinct from auth.uid()::text)
  ))
  from public.spaces s
  where s.id = p_space_id and auth.uid() is not null and woff_private.can_read_room(s.id);
$$;

create function public.member_snapshot(p_space_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select woff_private.member_snapshot(p_space_id);
$$;

create function public.open_invited_room(p_token text, p_display_name text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare room public.spaces;
begin
  room := public.join_room_invitation(p_token, p_display_name);
  return public.member_snapshot(room.id);
end;
$$;

-- Keep the grant and current note snapshot together. An absent snapshot
-- allows the server to resolve legacy entry-based notes under the same grant.
create function public.open_invited_note(p_token text, p_display_name text, p_note_slug text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare room public.spaces; snapshot jsonb;
begin
  room := public.join_room_invitation(p_token,p_display_name);
  snapshot := public.open_note(p_note_slug,p_display_name);
  if snapshot is not null and ((snapshot->>'space_id')::uuid is distinct from room.id
    or (snapshot->>'is_locked')::boolean) then raise exception 'Note unavailable'; end if;
  return jsonb_build_object('room',jsonb_build_object('id',room.id,'slug',room.slug,
    'access_version',room.access_version),'note',snapshot);
end;
$$;

-- Existing readers only. The caller falls back to the legacy resolver when
-- no visible modern row exists. Never return the document for sharing.
create function public.note_share_context(p_note_slug text, p_display_name text,
  p_cached_token text, p_cached_room text, p_cached_version integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare room record; joined public.spaces; token text := '';
begin
  select s.id,s.slug,s.access_version,s.secure_invites,s.creator_device_id,s.delivery_mode,n.is_locked
    into room from public.notes n join public.entries e on n.entry_id=e.id
    join public.spaces s on s.id=e.space_id where n.slug=p_note_slug;
  if not found then return null; end if;
  if room.is_locked then raise exception 'Private note'; end if;
  if p_cached_room=room.id::text and p_cached_version=room.access_version
      and p_cached_token ~ '^[a-f0-9]{64}$' then
    begin
      joined := public.join_room_invitation(p_cached_token,p_display_name);
      if joined.id is distinct from room.id then raise exception 'Invalid invitation'; end if;
      token := p_cached_token;
    exception when raise_exception then
      if sqlerrm <> 'Invalid invitation' then raise; end if;
    end;
  end if;
  if token='' and room.secure_invites and room.creator_device_id=auth.uid()::text then
    token := public.create_room_invitation(room.id,room.delivery_mode <> 'read_only',null)->>'token';
  end if;
  return jsonb_build_object('id',room.id,'slug',room.slug,'access_version',room.access_version,
    'token',token,'secure_invites',room.secure_invites);
end;
$$;

create function public.load_sender(p_dashboard boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  perform public.ensure_sender_account();
  if p_dashboard then return public.get_sender_dashboard(); end if;
  return public.get_sender_account();
end;
$$;

-- Use the same owner, membership, version and quota guards as the separate
-- calls. A failure anywhere rolls back the room, invitation and note together.
create function public.create_handoff(p_display_name text, p_note_slug text,
  p_public_code text, p_html text, p_document jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare created jsonb;
begin
  begin
    created := public.create_room_from_template(p_display_name);
  exception when raise_exception then
    if sqlerrm <> 'Pro is required' then raise; end if;
    created := public.create_space(p_display_name);
  end;
  perform public.create_note_entry((created->'space'->>'id')::uuid,
    p_note_slug, p_public_code, 'Project handoff');
  perform public.save_note_snapshot(p_note_slug, 'Project handoff', p_html, p_document, 1);
  return created;
end;
$$;

create function public.write_room_message(p_space_id uuid, p_entry_id uuid, p_text text, p_operation_id uuid default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare saved public.entries;
begin
  if auth.uid() is null or (p_space_id is null) = (p_entry_id is null)
    or p_text is null or length(trim(p_text)) not between 1 and 50000
    or p_text ~ '^(NOTE|DRAWING|PHOTO|PHOTOS):' then raise exception 'Invalid message'; end if;
  if not public.consume_rate_limit(case when p_entry_id is null then 'create_entry'
    else 'update_entry' end, 60, 60) then raise exception 'Too many requests. Please wait and try again.'; end if;
  if p_entry_id is null then
    -- Reuse the operation UUID as the primary key, including after a lost
    -- acknowledgement. Never acknowledge a collision with a different write.
    insert into public.entries(id,space_id,kind,text,meta,created_by_device_id)
      values(coalesce(p_operation_id,gen_random_uuid()),p_space_id,'text',p_text,null,auth.uid()::text)
      on conflict (id) do nothing returning * into saved;
    if not found then
      select * into saved from public.entries where id=p_operation_id
        and space_id=p_space_id and kind='text' and text=p_text
        and created_by_device_id=auth.uid()::text;
      if not found then raise exception 'Message unavailable'; end if;
    end if;
  else
    update public.entries set text=p_text,
      meta=coalesce(meta,'{}'::jsonb) || jsonb_build_object('edited_at',now())
    where id=p_entry_id and created_by_device_id=auth.uid()::text and kind='text'
      and coalesce(text,'') !~ '^(NOTE|DRAWING|PHOTO|PHOTOS):'
      and coalesce(meta->>'type','') <> 'note'
    returning * into saved;
    if not found then raise exception 'Message unavailable'; end if;
    if octet_length(saved.meta::text)>250000 then raise exception 'Entry metadata is too large'; end if;
  end if;
  return to_jsonb(saved);
end;
$$;

revoke all on function woff_private.member_snapshot(uuid), public.member_snapshot(uuid),
  public.open_invited_room(text,text), public.open_invited_note(text,text,text),
  public.note_share_context(text,text,text,text,integer), public.load_sender(boolean),
  public.create_handoff(text,text,text,text,jsonb), public.write_room_message(uuid,uuid,text,uuid)
  from public, anon;
grant execute on function woff_private.member_snapshot(uuid), public.member_snapshot(uuid),
  public.open_invited_room(text,text), public.open_invited_note(text,text,text),
  public.note_share_context(text,text,text,text,integer), public.load_sender(boolean),
  public.create_handoff(text,text,text,text,jsonb), public.write_room_message(uuid,uuid,text,uuid)
  to authenticated;
commit;
