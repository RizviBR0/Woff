begin;

-- Only a project operator can enroll the one verified Woff administrator.
-- Pin both the user ID and email so a future account with the same email does
-- not inherit the privilege.
create table woff_private.room_recovery_admin (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references woff_auth."user"(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) > 0)
);

alter table woff_private.room_recovery_admin enable row level security;
revoke all on table woff_private.room_recovery_admin
  from public, anon, authenticated, service_role, woff_auth_app;

create function woff_private.lock_room_recovery_admin()
returns boolean language sql set search_path = '' as $$
  select exists (
    select 1
    from woff_private.room_recovery_admin a
    join woff_auth."user" u on u.id = a.user_id and lower(u.email) = a.email
    where a.user_id = auth.uid() and u."emailVerified" and not u."isAnonymous"
    for update of a
  );
$$;
revoke all on function woff_private.lock_room_recovery_admin()
  from public, anon, authenticated, service_role, woff_auth_app;

-- Lookup prepares a pending confirmation. It has no effect on room ownership.
-- Reuse the same pending approval for repeated lookups of the same room state.
create or replace function public.preview_approved_room_transfer(p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid := auth.uid();
  room public.spaces;
  approval woff_private.room_transfer_approvals;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$'
    or not woff_private.lock_room_recovery_admin()
  then return null; end if;

  begin
    select * into strict room from public.spaces s
      where s.owner_recovery_hash = decode(p_hash, 'hex')
        and s.creator_device_id <> recipient::text
        and (s.expires_at is null or s.expires_at > clock_timestamp())
        and woff_private.room_active(s.id);
  exception when no_data_found or too_many_rows then
    return null;
  end;

  select * into approval from woff_private.room_transfer_approvals a
    where a.room_id = room.id and a.recipient_id = recipient
      and a.previous_owner = room.creator_device_id and a.access_version = room.access_version
      and a.completed_at is null and a.expires_at > clock_timestamp()
    order by a.approved_at desc, a.id
    limit 1;
  if not found then
    insert into woff_private.room_transfer_approvals
      (room_id, previous_owner, access_version, recipient_id, case_reference)
    values (room.id, room.creator_device_id, room.access_version, recipient, 'Admin-initiated transfer')
    returning * into approval;
  end if;

  return jsonb_build_object('approvalId', approval.id, 'slug', room.slug, 'caseReference', approval.case_reference);
end;
$$;

-- Keep the existing room lock, one-use checks, key rotation and audit update
-- behind the same administrator check at confirmation.
alter function public.complete_approved_room_transfer(uuid, text) set schema woff_private;
revoke all on function woff_private.complete_approved_room_transfer(uuid, text)
  from public, anon, authenticated, service_role, woff_auth_app;

create function public.complete_approved_room_transfer(p_approval_id uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not woff_private.lock_room_recovery_admin() then return null; end if;
  return woff_private.complete_approved_room_transfer(p_approval_id, p_hash);
end;
$$;

revoke all on function public.preview_approved_room_transfer(text),
  public.complete_approved_room_transfer(uuid, text) from public, anon, authenticated, service_role, woff_auth_app;
grant execute on function public.preview_approved_room_transfer(text),
  public.complete_approved_room_transfer(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
