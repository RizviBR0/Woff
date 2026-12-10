begin;

create schema woff_auth;
revoke all on schema woff_auth from public, anon, authenticated, service_role;

do $$ begin
  if not exists (select from pg_catalog.pg_roles where rolname = 'woff_auth_app') then
    create role woff_auth_app nologin noinherit;
  end if;
end $$;

create table woff_auth."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null,
  image text,
  "createdAt" timestamptz not null,
  "updatedAt" timestamptz not null,
  "isAnonymous" boolean not null default false
);

create table woff_auth.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references woff_auth."user" (id) on delete cascade
);
create index woff_auth_session_user_idx on woff_auth.session ("userId");

create table woff_auth.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references woff_auth."user" (id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null,
  "updatedAt" timestamptz not null,
  unique ("providerId", "accountId")
);
create index woff_auth_account_user_idx on woff_auth.account ("userId");

create table woff_auth.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null,
  "updatedAt" timestamptz not null
);
create index woff_auth_verification_identifier_idx on woff_auth.verification (identifier);

create table woff_auth.jwks (
  id uuid primary key default gen_random_uuid(),
  "publicKey" text not null,
  "privateKey" text not null,
  "createdAt" timestamptz not null,
  "expiresAt" timestamptz,
  alg text,
  crv text
);

create table woff_auth."rateLimit" (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);

-- Keep the established UUIDs. Legacy guest addresses are internal placeholders.
create function woff_auth.import_legacy_user(
  p_id uuid, p_email text, p_confirmed boolean, p_anonymous boolean, p_created_at timestamptz
) returns void language plpgsql set search_path = '' as $$
declare verified boolean := p_confirmed and not p_anonymous and nullif(trim(p_email), '') is not null;
begin
  insert into woff_auth."user" as existing
    (id, name, email, "emailVerified", "createdAt", "updatedAt", "isAnonymous")
  values (p_id, case when verified then split_part(p_email, '@', 1) else 'Guest' end,
    case when verified then lower(trim(p_email)) else p_id::text || '@guest.woff.invalid' end,
    verified, coalesce(p_created_at, now()), now(), not verified)
  on conflict (id) do update set
    name = excluded.name, email = excluded.email, "emailVerified" = true,
    "updatedAt" = now(), "isAnonymous" = false
  where existing."isAnonymous" and excluded."emailVerified";
end;
$$;

-- Mirror legacy creates and guest upgrades during the deployment transition.
-- Once the legacy session transition ends, remove this trigger and disable legacy signup.
create function woff_auth.sync_legacy_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform woff_auth.import_legacy_user(new.id, new.email, new.email_confirmed_at is not null,
    coalesce(new.is_anonymous, false), new.created_at);
  return new;
end;
$$;

lock table auth.users in share row exclusive mode;
select woff_auth.import_legacy_user(u.id, u.email, u.email_confirmed_at is not null,
  coalesce(u.is_anonymous, false), u.created_at)
from auth.users u;

create trigger woff_auth_sync_legacy_user
  after insert or update of email, email_confirmed_at, is_anonymous on auth.users
  for each row execute function woff_auth.sync_legacy_user();

-- Point Woff's application FKs at the Better Auth identities while retaining
-- the existing column types, UUIDs, constraint names and deletion behavior.
set local search_path = pg_catalog, public;
do $$
declare fk record;
begin
  for fk in
    select c.conrelid::regclass as relation, c.conname, pg_get_constraintdef(c.oid) as definition
    from pg_constraint c
    where c.confrelid = 'auth.users'::regclass
      and c.conrelid in ('public.content_reports'::regclass, 'public.space_members'::regclass,
        'public.notes'::regclass, 'public.action_rate_limits'::regclass, 'public.upload_intents'::regclass,
        'public.sender_entitlements'::regclass, 'woff_private.sender_checkout_reservations'::regclass,
        'woff_private.sender_templates'::regclass, 'woff_private.account_merge_tickets'::regclass)
  loop
    execute format('alter table %s drop constraint %I, add constraint %I %s',
      fk.relation, fk.conname, fk.conname,
      replace(fk.definition, 'REFERENCES auth.users', 'REFERENCES woff_auth."user"'));
  end loop;
end;
$$;

create or replace function woff_private.is_verified_sender(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from woff_auth."user" u
    where u.id = p_user_id and u."emailVerified" and not u."isAnonymous");
$$;

-- Used by both the existing single-use room proof and Better Auth guest sign-in.
create function woff_private.transfer_sender_rooms(p_source uuid, p_target uuid)
returns integer language plpgsql set search_path = '' as $$
declare room public.spaces; transferred integer := 0;
begin
  if p_source is null or p_source = p_target or not woff_private.is_verified_sender(p_target) then
    raise exception 'Verified target and distinct source required';
  end if;
  if exists (select from public.sender_entitlements where user_id = p_source
    and (customer_id is not null or subscription_id is not null)) then
    raise exception 'Sign in to the existing billing account instead';
  end if;

  insert into public.sender_entitlements (user_id) values (p_target) on conflict do nothing;
  perform pg_advisory_xact_lock(hashtextextended(least(p_source::text, p_target::text), 604031));
  perform pg_advisory_xact_lock(hashtextextended(greatest(p_source::text, p_target::text), 604031));
  for room in select * from public.spaces where creator_device_id = p_source::text for update loop
    update public.spaces set creator_device_id = p_target::text, access_version = access_version + 1,
      secure_invites = true, pairing_expires_at = null,
      owner_recovery_hash = extensions.digest(encode(extensions.gen_random_bytes(32), 'hex'), 'sha256')
    where id = room.id;
    perform woff_private.transfer_room_authorship(room.id, p_source::text, p_target);
    insert into public.space_members (space_id, user_id, display_name, access_version)
      values (room.id, p_target, 'Sender', room.access_version + 1)
      on conflict (space_id, user_id) do update set invitation_id = null, access_version = excluded.access_version,
        can_write = true, grant_expires_at = null;
    transferred := transferred + 1;
  end loop;
  return transferred;
end;
$$;
revoke all on function woff_private.transfer_sender_rooms(uuid, uuid) from public, anon, authenticated;

create or replace function public.redeem_account_merge_ticket(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ticket woff_private.account_merge_tickets; transferred integer;
begin
  if not woff_private.is_verified_sender(auth.uid()) or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Verified target account and merge proof are required';
  end if;
  select * into ticket from woff_private.account_merge_tickets
    where token_hash = extensions.digest(p_token, 'sha256') for update;
  if ticket.source_user_id is null or ticket.source_user_id = auth.uid()
    or ticket.expires_at <= now() or ticket.consumed_at is not null then
    raise exception 'Invalid merge proof';
  end if;
  transferred := woff_private.transfer_sender_rooms(ticket.source_user_id, auth.uid());
  update woff_private.account_merge_tickets set consumed_at = now() where token_hash = ticket.token_hash;
  return jsonb_build_object('merged', true, 'rooms_transferred', transferred);
end;
$$;

create function woff_auth.transfer_guest_rooms(p_source uuid, p_target uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from woff_auth."user" u where u.id = p_source and u."isAnonymous" for update) then
    raise exception 'An active guest identity is required';
  end if;
  return woff_private.transfer_sender_rooms(p_source, p_target);
end;
$$;

revoke all on all tables in schema woff_auth from public, anon, authenticated, service_role;
revoke all on all functions in schema woff_auth from public, anon, authenticated, service_role;
grant usage on schema woff_auth to woff_auth_app;
grant select, insert, update, delete on all tables in schema woff_auth to woff_auth_app;
grant execute on function woff_auth.transfer_guest_rooms(uuid, uuid) to woff_auth_app;

commit;
