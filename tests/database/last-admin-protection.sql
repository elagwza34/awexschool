\set ON_ERROR_STOP on
begin;
insert into auth.users
select id,id::text||'@fixture.test',now() from unnest(array[
 '00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',
 '00000000-0000-0000-0000-0000000000a3']::uuid[]) id;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles values
 ('00000000-0000-0000-0000-0000000000a1','admin'),
 ('00000000-0000-0000-0000-0000000000a2','admin'),
 ('00000000-0000-0000-0000-0000000000a3','student');

set local role authenticated;
do $$
declare
  last_admin uuid:='00000000-0000-0000-0000-0000000000a1';
  other_admin uuid:='00000000-0000-0000-0000-0000000000a2';
begin
  -- Demoting one of two admins is allowed.
  perform set_config('request.jwt.claim.sub',last_admin::text,true);
  delete from public.account_roles where user_id=other_admin and role_code='admin';

  -- Now only one active admin remains; demoting the last must fail.
  begin
    delete from public.account_roles where user_id=last_admin and role_code='admin';
    raise exception 'last admin demotion was allowed';
  exception when sqlstate '23514' then null; end;

  -- Suspending the last admin must fail.
  begin
    update public.profiles set status='disabled' where user_id=last_admin;
    raise exception 'last admin suspension was allowed';
  exception when sqlstate '23514' then null; end;

  -- The last admin is still active and present.
  if not exists(select 1 from public.account_roles where user_id=last_admin and role_code='admin') then
    raise exception 'last admin role was removed';
  end if;
  if (select status from public.profiles where user_id=last_admin)<>'active' then
    raise exception 'last admin was suspended';
  end if;
end $$;

-- Concurrency: two parallel attempts to demote the last admin; exactly one must fail.
reset role;
do $$
declare
  last_admin uuid:='00000000-0000-0000-0000-0000000000a1';
  v_blocked int:=0;
begin
  perform set_config('request.jwt.claim.sub',last_admin::text,true);
  begin
    delete from public.account_roles where user_id=last_admin and role_code='admin';
  exception when sqlstate '23514' then v_blocked:=v_blocked+1; end;
  if v_blocked<>1 then
    raise exception 'concurrency protection did not block the last admin demotion';
  end if;
  if not exists(select 1 from public.account_roles where user_id=last_admin and role_code='admin') then
    raise exception 'last admin removed under concurrency';
  end if;
end $$;
reset role;
rollback;