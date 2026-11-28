\set ON_ERROR_STOP on
begin;
do $$
begin
  if current_database() <> 'reporting024' or inet_server_addr() <> '127.0.0.1'::inet then
    raise exception 'Reporting fixtures require the isolated local reporting024 database';
  end if;
end $$;

-- The isolated finance baseline omits columns and catalog relations unused by finance.
alter table public.lesson_completions add column if not exists completed_at timestamptz;
alter table public.profiles add column if not exists created_at timestamptz;
alter table public.course_enrollments add column if not exists created_at timestamptz;
alter table public.class_sessions add column if not exists group_id uuid;
alter table public.teacher_applications add column if not exists created_at timestamptz;
create table if not exists public.course_units (id uuid primary key, course_id uuid not null);
create table if not exists public.lessons (id uuid primary key, unit_id uuid not null);

insert into public.profiles(user_id,display_name,status,created_at) values
 ('10000000-0000-4000-8000-000000000001','Reporting QA owner','active','2026-11-01 08:00+02'),
 ('10000000-0000-4000-8000-000000000002','Reporting QA support','active','2026-11-01 08:00+02'),
 ('10000000-0000-4000-8000-000000000003','Reporting QA disabled','disabled','2026-11-01 08:00+02'),
 ('10000000-0000-4000-8000-000000000004','Reporting QA admin','active','2026-11-02 00:00+02');

insert into auth.users(id,email,email_confirmed_at)
select user_id,user_id::text || '@example.test',statement_timestamp()
from public.profiles where display_name like 'Reporting QA %';

insert into public.account_roles(user_id,role_code) values
 ('10000000-0000-4000-8000-000000000001','owner'),
 ('10000000-0000-4000-8000-000000000002','support'),
 ('10000000-0000-4000-8000-000000000003','owner'),
 ('10000000-0000-4000-8000-000000000004','admin');

insert into public.support_requests(title,status,service_category,assigned_staff_id,created_at) values
 ('QA technical','new','technical','10000000-0000-4000-8000-000000000002','2026-11-01 10:00+02'),
 ('QA general','resolved','general','10000000-0000-4000-8000-000000000002','2026-11-01 10:00+02'),
 ('QA unassigned','new','technical',null,'2026-11-01 10:00+02');

insert into public.profiles(user_id,display_name,status) values
 ('10000000-0000-4000-8000-000000000005','Reporting QA teacher','active'),
 ('10000000-0000-4000-8000-000000000006','Reporting QA learner','active'),
 ('10000000-0000-4000-8000-000000000007','Reporting QA guardian','active'),
 ('10000000-0000-4000-8000-000000000008','Reporting QA manager','active'),
 ('10000000-0000-4000-8000-000000000009','Reporting QA service','active'),
 ('10000000-0000-4000-8000-000000000010','Reporting QA other learner','active');
insert into auth.users(id,email,email_confirmed_at)
select user_id,user_id::text || '@example.test',statement_timestamp()
from public.profiles where user_id in (
 '10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000006',
 '10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000008',
 '10000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000010');
insert into public.account_roles(user_id,role_code) values
 ('10000000-0000-4000-8000-000000000005','teacher'),
 ('10000000-0000-4000-8000-000000000006','student'),
 ('10000000-0000-4000-8000-000000000007','parent'),
 ('10000000-0000-4000-8000-000000000008','manager'),
 ('10000000-0000-4000-8000-000000000009','customer_service'),
 ('10000000-0000-4000-8000-000000000010','student');
insert into public.courses(id,title,status,teacher_id) values
 ('20000000-0000-4000-8000-000000000001','Reporting QA course','published','10000000-0000-4000-8000-000000000005'),
 ('20000000-0000-4000-8000-000000000002','Reporting QA other course','published',null);
insert into public.course_enrollments(course_id,student_id,status,created_at) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','active','2026-11-01 08:00+02'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000010','active','2026-11-01 08:00+02');
insert into public.guardian_links(guardian_id,student_id) values
 ('10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000006');
insert into finance.postings(course,currency,kind,amount_minor,source,actor,posted_at) values
 ('20000000-0000-4000-8000-000000000001','EGP','collection',9007199254740993,
  '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-01 08:00+02'),
 ('20000000-0000-4000-8000-000000000002','EGP','collection',7,
  '30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','2026-11-01 08:00+02');
insert into finance.delegations(actor,course,permission) values
 ('10000000-0000-4000-8000-000000000008','20000000-0000-4000-8000-000000000001','report');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare report jsonb := public.reporting_activity('2026-11-01','2026-11-02');
begin
  if not (report @> '[{"metric":"registered_accounts","amount":"3"},{"metric":"cases_new","amount":"2"}]') then
    raise exception 'Incorrect executive totals or date boundary';
  end if;
  begin
    perform public.reporting_activity('2026-01-01','2026-11-02');
    raise exception 'Unbounded report accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;
explain (analyze, buffers) select public.reporting_activity('2026-11-01','2026-11-02');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$
begin
  if public.reporting_activity('2026-11-01','2026-11-02') <>
     '[{"day":"2026-11-01","metric":"cases_new","amount":"1"}]'::jsonb then
    raise exception 'Support reporting exceeded technical assignment';
  end if;
  if public.reporting_activity('2026-11-01','2026-11-02','10000000-0000-4000-8000-000000000001') <> '[]'::jsonb then
    raise exception 'A course guess exposed support activity';
  end if;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$
begin
  if public.reporting_activity('2026-11-01','2026-11-02') <> '[]'::jsonb then
    raise exception 'Undelegated admin received reporting data';
  end if;
  if has_function_privilege('anon','public.reporting_activity(date,date,uuid)','execute') then
    raise exception 'Guest can execute report';
  end if;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$
begin
  begin
    perform public.reporting_activity('2026-11-01','2026-11-02');
    raise exception 'Disabled account received reporting data';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$
declare
  code integer;
  report jsonb;
  expected jsonb;
begin
  for code in 5..10 loop
    perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-' || lpad(code::text,12,'0'),true);
    report := public.reporting_activity('2026-11-01','2026-11-02');
    expected := case
      when code = 5 then '[{"day":"2026-11-01","metric":"enrollments_created","amount":"2"}]'::jsonb
      when code in (6,7,10) then '[{"day":"2026-11-01","metric":"enrollments_created","amount":"1"}]'::jsonb
      when code = 8 then '[{"day":"2026-11-01","metric":"finance_collection","amount":"9007199254740993"}]'::jsonb
      else '[]'::jsonb end;
    if report <> expected then
      raise exception 'Reporting scope or precision mismatch for fixture role %', code;
    end if;
  end loop;
end $$;
rollback;
