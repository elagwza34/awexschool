\set ON_ERROR_STOP on
begin;

insert into auth.users
select id,id::text||'@fixture.test',now() from unnest(array[
 '00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c2',
 '00000000-0000-0000-0000-0000000000c3']::uuid[]) id;
insert into public.profiles select id,'Fixture','active' from auth.users;
insert into public.account_roles values
 ('00000000-0000-0000-0000-0000000000c1','admin'),
 ('00000000-0000-0000-0000-0000000000c2','admin'),
 ('00000000-0000-0000-0000-0000000000c3','student');
insert into public.attendance_records(user_id) values ('00000000-0000-0000-0000-0000000000c3');

-- delete_blockers must detect the RESTRICT attendance dependency.
do $$
declare b text[];
begin
  b := public.delete_blockers('00000000-0000-0000-0000-0000000000c3');
  if not (b @> array['public.attendance_records']) then
    raise exception 'delete_blockers missed attendance_records: %', b;
  end if;
end $$;

-- Deleting a user with a RESTRICT dependent must be rejected by the database.
do $$
begin
  begin
    delete from auth.users where id='00000000-0000-0000-0000-0000000000c3';
    raise exception 'restricted delete was allowed';
  exception when sqlstate '23503' then null; end;
  if not exists(select 1 from public.attendance_records) then
    raise exception 'attendance history was destroyed';
  end if;
end $$;

-- Last-admin protection: demote/suspend/delete the final admin must fail.
set local role authenticated;
do $$
declare
  last_admin uuid:='00000000-0000-0000-0000-0000000000c1';
  other_admin uuid:='00000000-0000-0000-0000-0000000000c2';
begin
  perform set_config('request.jwt.claim.sub',last_admin::text,true);
  delete from public.account_roles where user_id=other_admin and role_code='admin';

  begin
    delete from public.account_roles where user_id=last_admin and role_code='admin';
    raise exception 'last admin demotion was allowed';
  exception when sqlstate '23514' then null; end;

  begin
    update public.profiles set status='disabled' where user_id=last_admin;
    raise exception 'last admin suspension was allowed';
  exception when sqlstate '23514' then null; end;

  begin
    delete from public.profiles where user_id=last_admin;
    raise exception 'last admin deletion was allowed';
  exception when sqlstate '23514' then null; end;
end $$;

-- Deactivation/reactivation of a non-admin is allowed and preserves records.
update public.profiles set status='disabled' where user_id='00000000-0000-0000-0000-0000000000c3';
do $$ begin
  if (select status from public.profiles where user_id='00000000-0000-0000-0000-0000000000c3')<>'disabled' then
    raise exception 'deactivation failed';
  end if;
end $$;
update public.profiles set status='active' where user_id='00000000-0000-0000-0000-0000000000c3';

-- Audit: postgres may append; authenticated may not; admin may read.
reset role;
insert into public.account_lifecycle_audit(actor_id,account_id,action)
 values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c3','deactivate');

set local role authenticated;
do $$
begin
  insert into public.account_lifecycle_audit(actor_id,account_id,action)
   values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c3','delete');
  raise exception 'authenticated audit append was allowed';
exception when sqlstate '42501' then null; end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',true);
do $$ begin
  if (select count(*) from public.account_lifecycle_audit) < 1 then
    raise exception 'admin cannot read the audit trail';
  end if;
end $$;

-- delete_blockers must not be executable by authenticated clients.
do $$
begin
  perform public.delete_blockers('00000000-0000-0000-0000-0000000000c3');
  raise exception 'authenticated executed delete_blockers';
exception when sqlstate '42501' then null; end $$;
reset role;

-- Educational/financial records survive deactivation.
do $$ begin
  if (select count(*) from public.attendance_records) <> 1 then
    raise exception 'attendance record was lost';
  end if;
end $$;

rollback;