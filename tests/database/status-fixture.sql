-- Only the disposable account_lifecycle clone. No real Auth or Storage.
create table auth.sessions(user_id uuid,id uuid default gen_random_uuid());
create function liveschool_internal.assurance_ok() returns boolean language sql as $$
  select current_setting('test.mfa_denied',true) is distinct from 'yes'
$$;
create function public.require_assurance() returns void language plpgsql as $$ begin return; end $$;
create table auth.refresh_tokens(user_id text, revoked boolean);
create schema storage;
create schema realtime;
create table storage.objects(owner_id uuid);
create table realtime.messages(owner_id uuid);
grant usage on schema storage,realtime to authenticated;
grant select on storage.objects,realtime.messages to authenticated;
alter table storage.objects enable row level security;
alter table realtime.messages enable row level security;
alter table public.profiles enable row level security;
create policy fixture on storage.objects for select to authenticated using(owner_id=auth.uid());
create policy fixture on realtime.messages for select to authenticated using(owner_id=auth.uid());
create policy fixture on public.profiles for select to authenticated using(user_id=auth.uid());
