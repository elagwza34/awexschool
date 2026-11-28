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
alter table public.support_request_activity add column if not exists created_at timestamptz;
alter table public.support_request_activity add column if not exists status text;
alter table public.courses add column if not exists subject_id text;
alter table public.learning_groups add column if not exists created_at timestamptz;
create table if not exists public.grades (id text primary key, stage_id text);
create table if not exists public.course_assignments (id uuid primary key, course_id uuid, due_on date);
create table if not exists public.course_assignment_submissions (assignment_id uuid, student_id uuid, submitted_at timestamptz);
alter table public.course_assignments add column if not exists due_on date;
alter table public.course_assignment_submissions add column if not exists submitted_at timestamptz;
alter table public.profiles add column if not exists created_at timestamptz;
alter table public.course_enrollments add column if not exists created_at timestamptz;
alter table public.class_sessions add column if not exists group_id uuid;
alter table public.teacher_applications add column if not exists created_at timestamptz;
create table if not exists public.course_units (id uuid primary key, course_id uuid not null);
create table if not exists public.lessons (id uuid primary key, unit_id uuid not null);

create table if not exists public.session_roster_entries (session_id uuid, student_id uuid);
create table if not exists public.session_attendance (session_id uuid, student_id uuid, status text);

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
insert into public.support_requests(title,status,service_category,assigned_staff_id,created_at) values
 ('QA service assignment','resolved','general','10000000-0000-4000-8000-000000000009','2026-11-01 10:00+02'),
 ('QA cross-desk assignment','new','technical','10000000-0000-4000-8000-000000000009','2026-11-01 10:00+02');
insert into public.support_request_activity(request_id,actor_id,event_type,status,created_at)
select id,'10000000-0000-4000-8000-000000000009','reply',null,'2026-11-01 10:01:15+02'
from public.support_requests where title = 'QA service assignment';
insert into public.support_request_activity(request_id,actor_id,event_type,status,created_at)
select id,'10000000-0000-4000-8000-000000000009','status','resolved','2026-11-01 10:05+02'
from public.support_requests where title = 'QA service assignment';
insert into public.courses(id,title,status,teacher_id) values
 ('20000000-0000-4000-8000-000000000001','Reporting QA course','published','10000000-0000-4000-8000-000000000005'),
 ('20000000-0000-4000-8000-000000000002','Reporting QA other course','published',null);
insert into public.course_enrollments(course_id,student_id,status,created_at) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','active','2026-11-01 08:00+02'),
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000010','active','2026-11-01 08:00+02');
insert into public.guardian_links(guardian_id,student_id) values
 ('10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000006');
insert into public.learning_groups(id, teacher_id, active, name, course_id) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005',true,
  'Reporting QA group','20000000-0000-4000-8000-000000000001');
insert into public.class_sessions(id, group_id, teacher_id, title, starts_at, ends_at, status) values
 ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000005','Reporting QA session','2026-11-01 11:00+02','2026-11-01 12:00+02','completed');
insert into public.session_roster_entries(session_id, student_id) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006'),
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000010');
insert into public.session_attendance(session_id, student_id, status) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','present');

insert into finance.postings(course,currency,kind,amount_minor,source,actor,posted_at) values
 ('20000000-0000-4000-8000-000000000001','EGP','collection',9007199254740993,
  '30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-01 08:00+02'),
 ('20000000-0000-4000-8000-000000000002','EGP','collection',7,
  '30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','2026-11-01 08:00+02'),
 ('20000000-0000-4000-8000-000000000001','EGP','refund',-3,
  '30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','2026-11-01 09:00+02');
insert into finance.delegations(actor,course,permission) values
 ('10000000-0000-4000-8000-000000000008','20000000-0000-4000-8000-000000000001','report');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare report jsonb := public.reporting_activity('2026-11-01','2026-11-02');
begin
  if not (report @> '[{"metric":"registered_accounts","amount":"3"},{"metric":"cases_new","amount":"3"}]') then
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
  if has_function_privilege('anon','public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)','execute') then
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
      when code = 5 then '[{"day":"2026-11-01","metric":"attendance_present","amount":"1"},
        {"day":"2026-11-01","metric":"attendance_unmarked","amount":"1"},
        {"day":"2026-11-01","metric":"enrollments_created","amount":"2"},
        {"day":"2026-11-01","metric":"sessions_completed","amount":"1"}]'::jsonb
      when code in (6,7) then '[{"day":"2026-11-01","metric":"attendance_present","amount":"1"},
        {"day":"2026-11-01","metric":"enrollments_created","amount":"1"}]'::jsonb
      when code = 10 then '[{"day":"2026-11-01","metric":"attendance_unmarked","amount":"1"},
        {"day":"2026-11-01","metric":"enrollments_created","amount":"1"}]'::jsonb
      when code = 8 then '[{"day":"2026-11-01","metric":"finance_collection","amount":"9007199254740993"},{"day":"2026-11-01","metric":"finance_net_collections","amount":"9007199254740990"},
        {"day":"2026-11-01","metric":"finance_refund","amount":"-3"}]'::jsonb
      else '[{"day":"2026-11-01","metric":"cases_first_reply_count","amount":"1"},
        {"day":"2026-11-01","metric":"cases_first_reply_seconds","amount":"75"},
        {"day":"2026-11-01","metric":"cases_first_resolution_count","amount":"1"},
        {"day":"2026-11-01","metric":"cases_first_resolution_seconds","amount":"300"},
        {"day":"2026-11-01","metric":"cases_resolved","amount":"1"}]'::jsonb end;
    if report <> expected then
      raise exception 'Reporting scope or precision mismatch for fixture role %', code;
    end if;
  end loop;
end $$;
do $$
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
  if not (public.reporting_activity('2026-11-01','2026-11-02', null,
    '40000000-0000-4000-8000-000000000001') @> '[{"metric":"sessions_completed","amount":"1"}]') then
    raise exception 'Assigned group is missing';
  end if;
  if public.reporting_activity('2026-11-01','2026-11-02', null,
    '40000000-0000-4000-8000-000000000002') <> '[]'::jsonb then
    raise exception 'Group filter crossed its scope';
  end if;
end $$;
-- Separate fixture dates keep the original exact-result authorization assertions intact.
reset role;
insert into public.grades(id,stage_id) values ('qa-grade','qa-stage');
update public.courses set grade_id='qa-grade',subject_id='qa-subject'
where id='20000000-0000-4000-8000-000000000001';
insert into public.course_units(id,course_id) values
 ('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
insert into public.lessons(id,unit_id) values
 ('60000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001'),
 ('60000000-0000-4000-8000-000000000003','60000000-0000-4000-8000-000000000001');
insert into public.lesson_completions(student_id,lesson_id,completed_at) values
 ('10000000-0000-4000-8000-000000000006','60000000-0000-4000-8000-000000000002','2026-11-02 08:00+02');
insert into public.course_assignments(id,course_id,due_on) values
 ('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-11-02');
insert into public.course_assignment_submissions(assignment_id,student_id,response,submitted_at) values
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','Fixture response','2026-11-02 09:00+02'),
 ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000010','Fixture response','2026-11-03 09:00+02');
insert into academic.exams(id,course) values
 ('80000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
insert into academic.versions(id,exam,revision,title,instructions,duration_seconds,pass_percent,opens_at,closes_at,state) values
 ('80000000-0000-4000-8000-000000000002','80000000-0000-4000-8000-000000000001',1,'Fixture exam','Fixture instructions',3600,60,'2026-11-02 09:00+02','2026-11-02 11:00+02','closed');
insert into academic.attempts(id,exam,version,student,started_at,deadline,submitted_at) values
 ('80000000-0000-4000-8000-000000000003','80000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000006','2026-11-02 09:00+02','2026-11-02 10:00+02','2026-11-02 09:30+02'),
 ('80000000-0000-4000-8000-000000000004','80000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000010','2026-11-02 09:00+02','2026-11-02 10:00+02','2026-11-02 09:30+02');
insert into academic.releases(attempt,revision,actor,score,maximum,passed,details,at) values
 ('80000000-0000-4000-8000-000000000003',1,'10000000-0000-4000-8000-000000000005',5,10,false,'[]','2026-11-02 11:00+02'),
 ('80000000-0000-4000-8000-000000000003',2,'10000000-0000-4000-8000-000000000005',8,10,true,'[]','2026-11-02 12:00+02'),
 ('80000000-0000-4000-8000-000000000004',1,'10000000-0000-4000-8000-000000000005',4,10,false,'[]','2026-11-02 11:00+02');
insert into finance.offers(id,course,title,kind,price_minor,duration_days,available_from) values
 ('90000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Fixture offer','monthly',500,30,'2026-10-01 08:00+02');
insert into finance.orders(id,request_id,payer,student,offer,course,currency,price_minor,discount_minor,terms,created_at) values
 ('90000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000006','90000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','EGP',500,0,'{}','2026-11-02 09:00+02');
insert into finance.orders(id,request_id,payer,student,offer,course,currency,price_minor,discount_minor,terms,created_at,renewal_of) values
 ('90000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000006','90000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','EGP',500,0,'{}','2026-11-02 10:00+02','90000000-0000-4000-8000-000000000002');
insert into finance.entitlements(order_id,student,course,starts_at,ends_at,grace_ends_at) values
 ('90000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','2026-11-02 09:15+02','2026-11-02 11:00+02','2026-11-02 12:00+02');
set local role authenticated;
do $$
declare report jsonb;
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000007',true);
  report := public.reporting_activity('2026-11-02','2026-11-03',p_grade=>'qa-grade',p_subject=>'qa-subject',p_stage=>'qa-stage');
  if not report @> '[{"metric":"exams_passed","amount":"1"},{"metric":"exams_released_results","amount":"1"},
    {"metric":"exams_score_basis_points","amount":"8000"},{"metric":"exams_score_seventy_to_eighty_nine","amount":"1"},{"metric":"assignments_due","amount":"1"},
    {"metric":"assignments_completed_on_time","amount":"1"},{"metric":"progress_available_lessons","amount":"2"},
    {"metric":"progress_completed_lessons","amount":"1"},{"metric":"subscriptions_renewal_requested","amount":"1"},
    {"metric":"subscriptions_expired","amount":"1"}]' or report @> '[{"metric":"exams_failed"}]' then
    raise exception 'Guardian reporting accuracy or learner isolation failed';
  end if;
  if public.reporting_activity('2026-11-02','2026-11-03',p_stage=>'unrelated') <> '[]'::jsonb then
    raise exception 'An unrelated stage returned activity';
  end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000010',true);
  report := public.reporting_activity('2026-11-02','2026-11-03');
  if not report @> '[{"metric":"exams_failed","amount":"1"},{"metric":"progress_completed_lessons","amount":"0"}]'
      or report @> '[{"metric":"exams_passed"}]' or report @> '[{"metric":"subscriptions_requested"}]' then
    raise exception 'Student reporting crossed account boundaries';
  end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
  report := public.reporting_activity('2026-11-02','2026-11-03',p_teacher=>'10000000-0000-4000-8000-000000000005');
  if not report @> '[{"metric":"exams_released_results","amount":"2"},{"metric":"assignments_due","amount":"2"},
    {"metric":"assignments_completed_on_time","amount":"1"}]' or report @> '[{"metric":"subscriptions_requested"}]' then
    raise exception 'Teacher report metrics or financial isolation failed';
  end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  if public.reporting_activity('2026-11-02','2026-11-03') @> '[{"metric":"exams_released_results"}]' then
    raise exception 'Executive exam metrics exposed a small cohort';
  end if;
end $$;

-- Verify cardinality and inspect the bounded date-window query with a larger fixture.
reset role;
insert into public.support_requests(title,status,service_category,created_at)
select 'Generated isolated reporting case','new','general',
  '2026-11-10 08:00+02'::timestamptz + make_interval(secs => n)
from generate_series(1, 10000) n;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
begin
  if not (public.reporting_activity('2026-11-10','2026-11-11')
      @> '[{"day":"2026-11-10","metric":"cases_new","amount":"10000"}]') then
    raise exception 'Large reporting fixture count is incorrect';
  end if;
end $$;
explain (analyze, buffers) select public.reporting_activity('2026-10-01','2027-01-01');
rollback;
