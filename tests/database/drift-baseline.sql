-- Minimal provider interfaces only, in a disposable PostgreSQL cluster.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema realtime;
create schema storage;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, banned_until timestamptz, deleted_at timestamptz,
 raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic',true) $$;
create table realtime.messages(extension text, topic text, payload jsonb);
alter table realtime.messages enable row level security;
create function realtime.send(payload jsonb,event text,topic text,private boolean) returns void language sql as $$
  insert into realtime.messages values ('broadcast',topic,payload);
$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key, bucket_id text, name text, owner uuid, owner_id text);
alter table storage.objects enable row level security;
grant usage on schema auth,realtime,storage to authenticated,anon,service_role;
grant select on realtime.messages to authenticated;
