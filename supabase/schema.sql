begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists nh_private;

revoke all on schema nh_private from public, anon, authenticated;
grant usage on schema nh_private to authenticated;

create table if not exists nh_private.editors (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists nh_private.gifts (
  gift_id uuid primary key,
  editor_id uuid not null references auth.users (id) on delete cascade,
  archive_path text not null unique,
  code_hash text not null
);

create table if not exists nh_private.visitor_grants (
  gift_id uuid not null references nh_private.gifts (gift_id) on delete cascade,
  visitor_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  primary key (gift_id, visitor_id)
);

create table if not exists nh_private.visitor_attempts (
  visitor_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null,
  attempts integer not null
);

revoke all on all tables in schema nh_private from public, anon, authenticated;

create or replace function public.nh_editor_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'is_anonymous' = 'false', false)
    and exists (
      select 1 from nh_private.editors editor where editor.user_id = (select auth.uid())
    );
$$;

create or replace function nh_private.owns_archive(object_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (select public.nh_editor_allowed())
    and split_part($1, '/', 1) = (select auth.uid())::text
    and $1 ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.]zip$';
$$;

create or replace function nh_private.is_current_archive(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from nh_private.gifts gift where gift.archive_path = $1
  );
$$;

create or replace function nh_private.can_download(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'is_anonymous' = 'true', false)
    and exists (
      select 1
      from nh_private.gifts gift
      join nh_private.visitor_grants access on access.gift_id = gift.gift_id
      where gift.archive_path = $1
        and access.visitor_id = (select auth.uid())
        and access.expires_at > now()
    );
$$;

create or replace function public.nh_publish_archive(gift_id uuid, archive_path text, invitation_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_gift alias for $1;
  requested_archive alias for $2;
  requested_code alias for $3;
  editor uuid := auth.uid();
  previous_owner uuid;
  previous_archive text;
begin
  if not public.nh_editor_allowed() then
    raise exception 'Editor not authorized' using errcode = '42501';
  end if;

  if requested_gift is null
    or not coalesce(nh_private.owns_archive(requested_archive), false)
    or split_part(requested_archive, '/', 2) <> requested_gift::text
    or not coalesce(requested_code ~ '^[A-Z0-9]{10,32}$', false) then
    raise exception 'Invalid gift, file, or invitation code' using errcode = '22023';
  end if;

  -- Serialize concurrent publication even when the gift has no row yet.
  perform pg_advisory_xact_lock(hashtextextended(requested_gift::text, 0));
  select gift.editor_id, gift.archive_path into previous_owner, previous_archive
  from nh_private.gifts gift where gift.gift_id = requested_gift;

  if previous_owner is not null and previous_owner <> editor then
    raise exception 'Gift owned by another editor' using errcode = '42501';
  end if;

  if not exists (
    select 1 from storage.objects object
    where object.bucket_id = 'nuestra-historia-gifts' and object.name = requested_archive
  ) then
    raise exception 'Archive has not been uploaded' using errcode = '22023';
  end if;

  insert into nh_private.gifts (gift_id, editor_id, archive_path, code_hash)
  values (requested_gift, editor, requested_archive, extensions.crypt(requested_code, extensions.gen_salt('bf', 8)))
  on conflict on constraint gifts_pkey do update
  set archive_path = excluded.archive_path, code_hash = excluded.code_hash;

  delete from nh_private.visitor_grants access where access.gift_id = requested_gift;
  return nullif(previous_archive, requested_archive);
end;
$$;

create or replace function public.nh_claim_archive(gift_id uuid, invitation_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_gift alias for $1;
  requested_code alias for $2;
  visitor uuid := auth.uid();
  try_count integer;
  current_archive text;
  current_hash text;
begin
  if visitor is null or (auth.jwt() ->> 'is_anonymous') is distinct from 'true' then
    raise exception 'Visitor session required' using errcode = '42501';
  end if;

  if requested_gift is null or not coalesce(requested_code ~ '^[A-Z0-9]{10,32}$', false) then
    return null;
  end if;

  insert into nh_private.visitor_attempts as attempt (visitor_id, window_started_at, attempts)
  values (visitor, now(), 1)
  on conflict on constraint visitor_attempts_pkey do update
  set window_started_at = case when attempt.window_started_at <= now() - interval '10 minutes'
                               then now() else attempt.window_started_at end,
      attempts = case when attempt.window_started_at <= now() - interval '10 minutes'
                      then 1 else least(attempt.attempts + 1, 11) end
  returning attempts into try_count;

  if try_count > 10 then
    return 'wait';
  end if;

  -- Keep the verified hash and granted revision consistent with a concurrent publication.
  select gift.archive_path, gift.code_hash into current_archive, current_hash
  from nh_private.gifts gift where gift.gift_id = requested_gift for share;
  if current_hash is null or extensions.crypt(requested_code, current_hash) <> current_hash then
    return null;
  end if;

  insert into nh_private.visitor_grants (gift_id, visitor_id, expires_at)
  values (requested_gift, visitor, now() + interval '5 minutes')
  on conflict on constraint visitor_grants_pkey do update set expires_at = excluded.expires_at;

  delete from nh_private.visitor_attempts attempt where attempt.visitor_id = visitor;
  return current_archive;
end;
$$;

revoke all on function public.nh_editor_allowed() from public, anon, authenticated;
revoke all on function public.nh_publish_archive(uuid, text, text) from public, anon, authenticated;
revoke all on function public.nh_claim_archive(uuid, text) from public, anon, authenticated;
revoke all on all functions in schema nh_private from public, anon, authenticated;

grant execute on function public.nh_editor_allowed() to authenticated;
grant execute on function public.nh_publish_archive(uuid, text, text) to authenticated;
grant execute on function public.nh_claim_archive(uuid, text) to authenticated;
grant execute on function nh_private.owns_archive(text) to authenticated;
grant execute on function nh_private.is_current_archive(text) to authenticated;
grant execute on function nh_private.can_download(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nuestra-historia-gifts', 'nuestra-historia-gifts', false, 50000000, array['application/zip'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists nh_archive_insert on storage.objects;
create policy nh_archive_insert on storage.objects for insert to authenticated
with check (bucket_id = 'nuestra-historia-gifts' and nh_private.owns_archive(name));

drop policy if exists nh_archive_read on storage.objects;
create policy nh_archive_read on storage.objects for select to authenticated
using (
  bucket_id = 'nuestra-historia-gifts' and (
    nh_private.owns_archive(name) or (
      storage.allow_only_operation('object.get_authenticated') and nh_private.can_download(name)
    )
  )
);

drop policy if exists nh_archive_delete_old on storage.objects;
create policy nh_archive_delete_old on storage.objects for delete to authenticated
using (
  bucket_id = 'nuestra-historia-gifts'
  and nh_private.owns_archive(name)
  and not nh_private.is_current_archive(name)
);

notify pgrst, 'reload schema';
commit;
