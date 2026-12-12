begin;

-- Project operators approve one room and one verified recipient for a support
-- case. App users and service API tokens have no access to this table.
create table woff_private.room_transfer_approvals (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  previous_owner text not null,
  access_version int not null,
  recipient_id uuid not null,
  case_reference text not null check (length(trim(case_reference)) between 1 and 120),
  approved_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  completed_at timestamptz,
  check (expires_at > approved_at and expires_at <= approved_at + interval '1 hour'),
  check (previous_owner <> recipient_id::text)
);

alter table woff_private.room_transfer_approvals enable row level security;
revoke all on table woff_private.room_transfer_approvals from public, anon, authenticated, service_role;
create index room_transfer_approvals_recipient_idx on woff_private.room_transfer_approvals (recipient_id, expires_at) where completed_at is null;

-- The hash only matches a room within an existing approval. It is never an
-- authentication factor or a substitute for a recovery key.
create function public.preview_approved_room_transfer(p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare matched jsonb;
begin
  if not woff_private.is_verified_sender(auth.uid())
    or p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
  then return null; end if;
  select jsonb_build_object('approvalId', a.id, 'slug', s.slug, 'caseReference', a.case_reference)
    into matched
    from woff_private.room_transfer_approvals a
    join public.spaces s on s.id = a.room_id
      and s.creator_device_id = a.previous_owner and s.access_version = a.access_version
    where a.recipient_id = auth.uid() and a.completed_at is null
      and a.expires_at > clock_timestamp()
      and s.owner_recovery_hash = decode(p_hash, 'hex')
      and woff_private.room_active(s.id)
    order by a.approved_at desc
    limit 1;
  return matched;
end;
$$;

create function public.complete_approved_room_transfer(p_approval_id uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid := auth.uid();
  approval woff_private.room_transfer_approvals;
  room public.spaces;
  next_key text;
begin
  if not woff_private.is_verified_sender(recipient)
    or p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
  then return null; end if;
  if not public.consume_rate_limit('recover_space', 5, 3600) then return null; end if;

  select * into approval from woff_private.room_transfer_approvals
    where id = p_approval_id and recipient_id = recipient and completed_at is null
    for update;
  if not found or approval.expires_at <= clock_timestamp() then return null; end if;

  select * into room from public.spaces where id = approval.room_id for update;
  if not found or room.creator_device_id is distinct from approval.previous_owner
    or room.access_version is distinct from approval.access_version
    or room.owner_recovery_hash is distinct from decode(p_hash, 'hex')
    or approval.expires_at <= clock_timestamp()
    or (room.expires_at is not null and room.expires_at <= clock_timestamp())
    or not woff_private.room_active(room.id)
  then return null; end if;

  next_key := upper(encode(extensions.gen_random_bytes(16), 'hex'));
  update public.spaces set creator_device_id = recipient::text,
    owner_recovery_hash = extensions.digest(next_key, 'sha256'),
    access_version = access_version + 1, secure_invites = true,
    code_enabled = false, pairing_expires_at = null
    where id = room.id returning * into room;
  perform woff_private.transfer_room_authorship(room.id, approval.previous_owner, recipient);
  insert into public.space_members (space_id, user_id, display_name, access_version)
    values (room.id, recipient, 'Owner', room.access_version)
    on conflict (space_id, user_id) do update set invitation_id = null,
      access_version = excluded.access_version, can_write = true, grant_expires_at = null;
  update woff_private.room_transfer_approvals set completed_at = clock_timestamp()
    where id = approval.id;

  return jsonb_build_object('space', woff_private.room_payload(room), 'recoveryKey', next_key);
end;
$$;

revoke all on function public.preview_approved_room_transfer(text),
  public.complete_approved_room_transfer(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.preview_approved_room_transfer(text),
  public.complete_approved_room_transfer(uuid, text) to authenticated;

commit;
