\set ON_ERROR_STOP on
begin;
do $$ begin
  if current_database() <> 'reporting024' or inet_server_addr() is distinct from '127.0.0.1'::inet then
    raise exception 'Disposable reporting024 only';
  end if;
end $$;
-- The reporting fixture omits the lookup grants used by policy subqueries.
grant usage on schema auth to authenticated;
grant select on public.profiles,public.account_roles to authenticated;
insert into auth.users(id,email,email_confirmed_at)
select md5('request-'||k)::uuid,k||'@example.test',now()
from unnest(array['student','second','admin','manager','support']) k;
insert into public.profiles(user_id,display_name,status)
select md5('request-'||k)::uuid,k,'active'
from unnest(array['student','second','admin','manager','support']) k;
insert into public.account_roles(user_id,role_code)
select md5('request-'||k)::uuid,case when k='second' then 'student' else k end
from unnest(array['student','second','admin','manager','support']) k;
insert into public.grades values ('request-grade','request-stage');
insert into public.subjects values ('request-subject');
insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,starts_on,ends_on,capacity,status)
values(md5('request-class')::uuid,'Request test','','','request-grade','request-subject',current_date,current_date+1,5,'scheduled');
set local role authenticated;
do $$
declare
 c uuid:=md5('request-class')::uuid;
 learner uuid:=md5('request-student')::uuid;
 other uuid:=md5('request-second')::uuid;
 rid uuid;
begin
 perform set_config('request.jwt.claim.sub',learner::text,true);
 insert into public.remedial_join_requests(class_id,student_id) values(c,learner) returning id into rid;
 assert exists(select from public.remedial_join_requests where id=rid and status='pending');
 update public.remedial_join_requests set status='approved' where id=rid;
 assert not found;
 perform set_config('request.jwt.claim.sub',other::text,true);
 assert not exists(select from public.remedial_join_requests where id=rid);
 insert into public.remedial_join_requests(class_id,student_id) values(c,other);
 perform set_config('request.jwt.claim.sub',md5('request-support')::uuid::text,true);
 assert (select count(*) from public.remedial_join_requests where class_id=c)=2;
 update public.remedial_join_requests set status='rejected' where id=rid;
 assert not found;
 perform set_config('request.jwt.claim.sub',md5('request-manager')::uuid::text,true);
 update public.remedial_join_requests set status='approved',reviewed_by=auth.uid(),reviewed_at=now() where id=rid;
 assert found;
 perform set_config('request.jwt.claim.sub',md5('request-admin')::uuid::text,true);
 update public.remedial_join_requests set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where class_id=c and student_id=other;
 assert found;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 assert (select count(*) from public.remedial_join_requests where class_id=c)=1;
 assert exists(select from public.remedial_join_requests where id=rid and status='approved');
 perform set_config('request.jwt.claim.sub',other::text,true);
 assert exists(select from public.remedial_join_requests where class_id=c and student_id=other and status='rejected');
end $$;
reset role;
do $$ begin
 assert not exists(select from public.remedial_memberships where class_id=md5('request-class')::uuid);
end $$;
rollback;
\echo PASS remedial request submission, isolation, support read and staff review
