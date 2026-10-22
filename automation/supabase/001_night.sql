-- Night Studio dashboard store. A tiny document store in a private schema.
-- The Vercel app reaches it only through the token-checked functions below (anon key + DASHBOARD_TOKEN);
-- the scheduled Claude run writes with full SQL access through the Supabase connector.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists night;
revoke all on schema night from public, anon, authenticated;

create table if not exists night.docs (
  collection text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists docs_updated on night.docs (collection, updated_at desc);
alter table night.docs enable row level security;

create table if not exists night.secrets (key text primary key, value text not null);
alter table night.secrets enable row level security;

-- Upsert helper used by the studio run: merge (default) or replace a document, bumping its version.
create or replace function night.put(p_collection text, p_id text, p_data jsonb, p_merge boolean default true)
returns jsonb language sql as $$
  insert into night.docs as d (collection, id, data) values (p_collection, p_id, coalesce(p_data, '{}'::jsonb))
  on conflict (collection, id) do update
    set data = case when p_merge then d.data || excluded.data else excluded.data end,
        version = d.version + 1, updated_at = now()
  returning jsonb_build_object('collection', collection, 'id', id, 'version', version);
$$;

-- Append one line to the activity log (one row per entry).
create or replace function night.log(p_level text, p_msg text)
returns void language sql as $$
  insert into night.docs (collection, id, data)
  values ('log', to_char(clock_timestamp() at time zone 'utc', 'YYYYMMDDHH24MISSUS'),
          jsonb_build_object('level', p_level, 'msg', p_msg, 'ts', (extract(epoch from clock_timestamp()) * 1000)::bigint));
$$;

create or replace function night.check_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or not exists (
    select 1 from night.secrets where key = 'dashboard_token_sha256'
      and value = encode(extensions.digest(p_token, 'sha256'), 'hex')) then
    raise exception 'not authorised' using errcode = '28000';
  end if;
end $$;

-- Dashboard read: every document in the given collections (newest first, capped per collection).
create or replace function public.night_read(p_token text, p_collections text[], p_limit integer default 400)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare out jsonb := '{}'::jsonb; c text;
begin
  perform night.check_token(p_token);
  foreach c in array p_collections loop
    out := out || jsonb_build_object(c, coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'data', data, 'version', version, 'updatedAt', updated_at) order by updated_at desc)
      from (select * from night.docs where collection = c order by updated_at desc limit least(p_limit, 2000)) s), '[]'::jsonb));
  end loop;
  return out;
end $$;

-- Dashboard write: only the owner-controlled collections.
create or replace function public.night_write(p_token text, p_collection text, p_id text, p_data jsonb, p_merge boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform night.check_token(p_token);
  if p_collection not in ('settings', 'ideas', 'requests', 'notes') then
    raise exception 'collection % is read-only from the dashboard', p_collection;
  end if;
  return night.put(p_collection, p_id, p_data, p_merge);
end $$;

create or replace function public.night_delete(p_token text, p_collection text, p_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform night.check_token(p_token);
  if p_collection not in ('ideas', 'requests', 'notes') then
    raise exception 'collection % cannot be deleted from the dashboard', p_collection;
  end if;
  delete from night.docs where collection = p_collection and id = p_id;
end $$;

revoke all on function night.put(text, text, jsonb, boolean), night.log(text, text), night.check_token(text) from public, anon, authenticated;
revoke all on function public.night_read(text, text[], integer), public.night_write(text, text, text, jsonb, boolean), public.night_delete(text, text, text) from public;
grant execute on function public.night_read(text, text[], integer), public.night_write(text, text, text, jsonb, boolean), public.night_delete(text, text, text) to anon;
