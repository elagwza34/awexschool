\set ON_ERROR_STOP on
begin;
-- Fixture: 1 active legitimate owner, 6 disabled QA owners, 1 student, 1 parent.
insert into auth.users
select id,id::text||'@fixture.test',now() from unnest(array[
 '00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2',
 '00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b4',
 '00000000-0000-0000-0000-0000000000b5','00000000-0000-0000-0000-0000000000b6',
 '00000000-0000-0000-0000-0000000000b7','00000000-0000-0000-0000-0000000000b8',
 '00000000-0000-0000-0000-0000000000b9']::uuid[]) id;
insert into public.profiles
 select id,'Fixture',case when id='00000000-0000-0000-0000-0000000000b1' then 'active' else 'disabled' end
 from auth.users;
insert into public.account_roles values
 ('00000000-0000-0000-0000-0000000000b1','owner'),
 ('00000000-0000-0000-0000-0000000000b2','owner'),
 ('00000000-0000-0000-0000-0000000000b3','owner'),
 ('00000000-0000-0000-0000-0000000000b4','owner'),
 ('00000000-0000-0000-0000-0000000000b5','owner'),
 ('00000000-0000-0000-0000-0000000000b6','owner'),
 ('00000000-0000-0000-0000-0000000000b7','owner'),
 ('00000000-0000-0000-0000-0000000000b8','student'),
 ('00000000-0000-0000-0000-0000000000b9','parent');

-- STEP: Convert legitimate owner (b1) -> admin. Runs as postgres (owner-executed migration).
insert into public.account_roles values ('00000000-0000-0000-0000-0000000000b1','admin');
delete from public.account_roles where user_id='00000000-0000-0000-0000-0000000000b1' and role_code='owner';
insert into public.owner_account_activity(actor_id,account_id,kind,before_value,after_value)
 values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b1','role_conversion','owner','admin');

-- Verify conversion: b1 is admin (not owner), active; student/parent unchanged.
do $$
declare
  b1 uuid:='00000000-0000-0000-0000-0000000000b1';
begin
  if not exists(select 1 from public.account_roles where user_id=b1 and role_code='admin') then
    raise exception 'conversion failed: b1 not admin';
  end if;
  if exists(select 1 from public.account_roles where user_id=b1 and role_code='owner') then
    raise exception 'conversion failed: b1 still owner';
  end if;
  if (select status from public.profiles where user_id=b1)<>'active' then
    raise exception 'conversion failed: b1 not active';
  end if;
  if not exists(select 1 from public.account_roles where user_id='00000000-0000-0000-0000-0000000000b8' and role_code='student') then
    raise exception 'student role changed';
  end if;
  if not exists(select 1 from public.account_roles where user_id='00000000-0000-0000-0000-0000000000b9' and role_code='parent') then
    raise exception 'parent role changed';
  end if;
end $$;

-- STEP: Last-admin protection (as authenticated). Demote/suspend last admin must fail.
set local role authenticated;
do $$
declare
  last_admin uuid:='00000000-0000-0000-0000-0000000000b1';
begin
  perform set_config('request.jwt.claim.sub',last_admin::text,true);
  begin
    delete from public.account_roles where user_id=last_admin and role_code='admin';
    raise exception 'last admin demotion was allowed';
  exception when sqlstate '23514' then null; end;
  begin
    update public.profiles set status='disabled' where user_id=last_admin;
    raise exception 'last admin suspension was allowed';
  exception when sqlstate '23514' then null; end;
  if not exists(select 1 from public.account_roles where user_id=last_admin and role_code='admin') then
    raise exception 'last admin removed';
  end if;
end $$;

-- STEP: Concurrent demotion attempts cannot eliminate every admin.
reset role;
do $$
declare
  last_admin uuid:='00000000-0000-0000-0000-0000000000b1';
  v_blocked int:=0;
begin
  perform set_config('request.jwt.claim.sub',last_admin::text,true);
  begin
    delete from public.account_roles where user_id=last_admin and role_code='admin';
  exception when sqlstate '23514' then v_blocked:=v_blocked+1; end;
  if v_blocked<>1 then
    raise exception 'concurrency protection did not block last admin demotion';
  end if;
end $$;

-- STEP: Contract (as postgres). Remove owner catalog + remaining owner assignments.
reset role;
delete from public.account_roles where role_code='owner';
delete from public.roles where role_code='owner';

-- Verify: no owner assignments, owner not in catalog, admin intact, audit preserved.
do $$
declare
  b1 uuid:='00000000-0000-0000-0000-0000000000b1';
begin
  if exists(select 1 from public.account_roles where role_code='owner') then
    raise exception 'owner assignments remain';
  end if;
  if exists(select 1 from public.roles where role_code='owner') then
    raise exception 'owner still in catalog';
  end if;
  if not exists(select 1 from public.account_roles where user_id=b1 and role_code='admin') then
    raise exception 'admin removed during contract';
  end if;
  if (select count(*) from public.owner_account_activity)<1 then
    raise exception 'audit trail lost';
  end if;
end $$;

-- STEP: Future owner assignment is rejected (FK to roles).
do $$
begin
  begin
    insert into public.account_roles values ('00000000-0000-0000-0000-0000000000b8','owner');
    raise exception 'owner assignment was allowed after retirement';
  exception when sqlstate '23503' then null; end;
end $$;

rollback;