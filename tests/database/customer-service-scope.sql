-- Disposable service fixture only, using the native runner's existing cluster roles.
create schema auth;
create schema liveschool_internal;
grant usage on schema auth,liveschool_internal to authenticated;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table public.roles(code text primary key,label text);
create table public.profiles(user_id uuid primary key,display_name text,status text);
create table public.account_roles(user_id uuid primary key,role_code text);
create function liveschool_internal.has_active_role(actor uuid, allowed text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join public.account_roles r using(user_id)
    where p.user_id=actor and p.status='active' and r.role_code=any(allowed))
$$;
create table public.support_requests(id uuid primary key,title text,details text,contact_name text,contact_email text,status text,created_at timestamptz);
create table public.support_replies(request_id uuid,author_id uuid,body text,created_at timestamptz);
alter table public.support_requests enable row level security;
alter table public.support_replies enable row level security;
alter table public.profiles enable row level security;
alter table public.account_roles enable row level security;
grant select on public.account_roles,public.profiles to authenticated;
\ir ../../supabase/migrations/20261127120000_customer_service_scope.sql
\ir ../../supabase/tests/customer_service_contract.sql

begin;
create temporary table actors as
select role_code,gen_random_uuid() id from unnest(array['customer_service','manager','support','student']) role_code;
grant select on actors to authenticated;
insert into public.profiles select id,role_code,'active' from actors;
insert into public.account_roles select id,role_code from actors;
insert into public.support_requests(id,status,service_category,assigned_staff_id)
select gen_random_uuid(),'new',category,id from actors cross join unnest(array['general','technical']) category
where role_code='customer_service';
insert into public.support_requests(id,status,service_category,assigned_staff_id)
select gen_random_uuid(),'new','general',id from actors where role_code='support';
create temporary table cases as select id,service_category,assigned_staff_id from public.support_requests;
grant select on cases to authenticated;
set local role authenticated;
do $$
declare
  service_id uuid := (select id from actors where role_code='customer_service');
  manager_id uuid := (select id from actors where role_code='manager');
  ticket uuid := (select id from cases where assigned_staff_id=service_id and service_category='general');
  other uuid;
begin
  perform set_config('request.jwt.claim.sub',service_id::text,true);
  if (select count(id) from public.support_requests)<>1 or
    (select count(*) from public.service_escalation_targets() where id=manager_id)<>1
    then raise exception 'request or escalation scope'; end if;
  for other in select id from cases where id<>ticket loop
    if public.update_assigned_service_request(other,'reply','wrong scope') is distinct from false
      or public.assign_service_request(other,'general',service_id) is distinct from false
      then raise exception 'cross-scope RPC'; end if;
  end loop;
  begin
    update public.account_roles set role_code='admin' where user_id=service_id;
    raise exception 'role escalation permitted';
  exception when insufficient_privilege then null; end;
  if public.update_assigned_service_request(ticket,'status','in-progress') is distinct from true
    or public.update_assigned_service_request(ticket,'reply','scoped reply') is distinct from true
    or public.update_assigned_service_request(ticket,'escalate',null,service_id) is distinct from false
    or public.update_assigned_service_request(ticket,'escalate',null,manager_id) is distinct from true
    then raise exception 'assigned action contract'; end if;
  perform set_config('request.jwt.claim.sub',manager_id::text,true);
  if (select count(id) from public.support_requests)<>1 or
     (select count(*) from public.support_request_activity)<>3 or
     (select count(body) from public.support_replies)<>1 then raise exception 'escalation not visible'; end if;
  perform set_config('request.jwt.claim.sub',service_id::text,true);
end $$;
reset role;
update public.profiles set status='disabled' where user_id=auth.uid();
set local role authenticated;
do $$
begin
  if exists(select id from public.support_requests) or exists(select body from public.support_replies)
    or exists(select 1 from public.support_request_activity) or exists(select 1 from public.service_escalation_targets())
    or public.update_assigned_service_request((select id from cases where assigned_staff_id=auth.uid() and service_category='general'),'status','resolved') is distinct from false
    then raise exception 'disabled service retained access'; end if;
end $$;
rollback;
