-- Room membership is already enforced by the SELECT policy on public.spaces.
-- A new access version gets a new channel after a room is revoked.
create policy "Room members receive activity" on realtime.messages
  for select to authenticated
  using (
    extension in ('presence', 'broadcast')
    and exists (
      select 1 from public.spaces s
      where s.id = substring((select realtime.topic()) from
        '^woff-room:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):[0-9]+$')::uuid
        and (select realtime.topic()) = 'woff-room:' || s.id || ':' || s.access_version
    )
  );

-- Clients can announce transient presence, never entry insertions or removals.
create policy "Room members track presence" on realtime.messages
  for insert to authenticated
  with check (
    extension = 'presence'
    and exists (
      select 1 from public.spaces s
      where s.id = substring((select realtime.topic()) from
        '^woff-room:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):[0-9]+$')::uuid
        and (select realtime.topic()) = 'woff-room:' || s.id || ':' || s.access_version
    )
  );

-- DELETE cannot be filtered by space_id in Postgres Changes. Send only the
-- committed ID. Clients still read content through the entries RLS policy.
create function woff_private.signal_room_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  item public.entries;
  channel text;
begin
  if tg_op = 'DELETE' then item := old; else item := new; end if;
  if item.meta @> '{"is_locked":true}'::jsonb and item.meta ? 'content' then
    return null;
  end if;
  select 'woff-room:' || id || ':' || access_version into channel
    from public.spaces where id = item.space_id;
  if channel is not null then
    perform realtime.send(jsonb_build_object('id', item.id),
      case when tg_op = 'DELETE' then 'entry_deleted' else 'entry_inserted' end,
      channel, true);
  end if;
  return null;
exception when others then
  -- A transient broadcast failure must never roll back a post or deletion.
  raise warning 'Room notification unavailable (%)', sqlstate;
  return null;
end;
$$;

revoke all on function woff_private.signal_room_entry() from public, anon, authenticated;
create trigger signal_room_entry after insert or delete on public.entries
  for each row execute function woff_private.signal_room_entry();
