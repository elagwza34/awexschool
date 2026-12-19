-- Run only in the reconstructed, empty native drift fixture after the candidate.
begin;
create temporary table test_actors as
select gen_random_uuid() as id, role_code from unnest(array['admin','manager','support','customer_service','student','parent','teacher']) role_code;
grant select on test_actors to authenticated;
insert into auth.users (id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
select id,id::text||'@fixture.test',now(),jsonb_build_object('liveschool_role',role_code),'{}'::jsonb from test_actors;
-- This older bootstrap does not provision the service role. Set its fixture explicitly.
update public.account_roles set role_code='customer_service' where user_id=(select id from test_actors where role_code='customer_service');
set local role authenticated;
do $$
declare a record;
begin
  for a in select * from test_actors loop
    perform set_config('request.jwt.claim.sub',a.id::text,true);
    if not exists(select 1 from public.account_roles where user_id=a.id and role_code=a.role_code)
       or not exists(select 1 from public.profiles where user_id=a.id and status='active')
    then raise exception 'missing role/profile %',a.role_code; end if;
    if exists(select 1 from public.account_roles where user_id<>a.id) then
      raise exception 'unscoped role read %',a.role_code;
    end if;
    begin
      update public.account_roles set role_code='student' where user_id=a.id;
      if found then raise exception 'direct role mutation %',a.role_code; end if;
    exception when insufficient_privilege then null;
    end;
    raise notice 'RLS role fixture PASS %',a.role_code;
  end loop;
end $$;
reset role;
do $$
declare administrator uuid := (select id from test_actors where role_code='admin');
begin
  begin
    update public.account_roles set role_code='student' where user_id=administrator;
    raise exception 'role lost under full trigger set';
  exception when check_violation then null; end;
  begin
    update public.profiles set status='pending' where user_id=administrator;
    raise exception 'profile lost under full trigger set';
  exception when check_violation then null; end;
  begin
    delete from auth.users where id=administrator;
    raise exception 'auth deletion lost final admin';
  exception when check_violation then null; end;
  if not exists(select 1 from public.account_roles where user_id=administrator and role_code='admin') then
    raise exception 'admin did not survive'; end if;
end $$;
rollback;
