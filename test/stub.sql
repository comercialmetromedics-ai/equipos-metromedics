-- Simula lo mínimo de Supabase (auth y storage) para probar el esquema en Postgres local
create schema if not exists auth; create schema if not exists storage;
do $$ begin create role authenticated; exception when others then null; end $$;
do $$ begin create role anon; exception when others then null; end $$;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table if not exists storage.buckets (id text primary key, name text, public boolean);
create table if not exists storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
create or replace function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
alter table storage.objects enable row level security;
do $$ begin create publication supabase_realtime; exception when others then null; end $$;
grant usage on schema public, auth, storage to authenticated;
grant select on auth.users to authenticated;
