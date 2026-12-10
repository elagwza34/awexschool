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

do $$
declare
  owner_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  manager_id uuid := gen_random_uuid();
  teacher_id uuid := gen_random_uuid();
  learner_id uuid := gen_random_uuid();
  unrelated_id uuid := gen_random_uuid();
  guardian_id uuid := gen_random_uuid();
  class_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  group_id uuid := gen_random_uuid();
  regular_id uuid := gen_random_uuid();
  remedial_id uuid := gen_random_uuid();
  cancelled_id uuid := gen_random_uuid();
  rows jsonb;
  actor uuid;
begin
  insert into auth.users(id,email,email_confirmed_at)
    select id, id::text || '@example.test', now()
    from unnest(array[owner_id,admin_id,manager_id,teacher_id,learner_id,unrelated_id,guardian_id]) id;
  insert into public.profiles(user_id,display_name,status)
    select id, 'Reporting fixture', 'active'
    from unnest(array[owner_id,admin_id,manager_id,teacher_id,learner_id,unrelated_id,guardian_id]) id;
  insert into public.account_roles values (owner_id,'owner'), (admin_id,'admin'),
    (manager_id,'manager'), (teacher_id,'teacher'), (learner_id,'student'),
    (unrelated_id,'student'), (guardian_id,'parent');
  insert into public.guardian_links values (guardian_id,learner_id);
  insert into public.grades(id,stage_id) values ('report-remedial','report-stage'),('report-regular','report-stage');
  insert into public.subjects values ('report-subject');
  insert into public.teacher_profiles values (teacher_id,'report-subject');
  insert into public.courses(id,title,grade_id,subject_id,status,teacher_id)
    values (course_id,'Regular','report-regular','report-subject','published',teacher_id);
  insert into public.learning_groups(id,teacher_id,active,name,course_id)
    values (group_id,teacher_id,true,'Regular',course_id);
  insert into public.remedial_classes(id,name,description,objectives,grade_id,subject_id,teacher_id,starts_on,ends_on,capacity,status)
    values (class_id,'Remedial','','','report-remedial','report-subject',teacher_id,'2026-11-01','2026-11-07',10,'active');
  insert into public.class_sessions(id,group_id,remedial_class_id,teacher_id,title,starts_at,ends_at,status) values
    (regular_id,group_id,null,teacher_id,'Regular','2026-11-01 00:10+02','2026-11-01 01:10+02','completed'),
    (remedial_id,null,class_id,teacher_id,'Remedial','2026-11-01 00:00+02','2026-11-01 01:00+02','completed'),
    (cancelled_id,null,class_id,teacher_id,'Cancelled','2026-11-01 02:00+02','2026-11-01 03:00+02','cancelled'),
    (gen_random_uuid(),null,class_id,teacher_id,'Outside period','2026-11-02 00:00+02','2026-11-02 01:00+02','completed');
  insert into public.session_roster_entries(session_id,student_id) values
    (regular_id,learner_id),(remedial_id,learner_id),(remedial_id,unrelated_id),(cancelled_id,learner_id);
  insert into public.session_attendance(session_id,student_id,status) values
    (remedial_id,learner_id,'present'),(cancelled_id,learner_id,'present');

  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  rows := public.reporting_activity('2026-11-01','2026-11-02');
  if not (rows @> '[{"day":"2026-11-01","metric":"sessions_completed","amount":"2"},
                   {"metric":"sessions_cancelled","amount":"1"},
                   {"metric":"attendance_present","amount":"1"},
                   {"metric":"attendance_unmarked","amount":"2"}]') then
    raise exception 'Mixed session totals incorrect: %', rows;
  end if;
  rows := public.reporting_activity('2026-11-01','2026-11-02',p_group=>group_id);
  if not (rows @> '[{"metric":"sessions_completed","amount":"1"},{"metric":"attendance_unmarked","amount":"1"}]')
      or rows @> '[{"metric":"attendance_present"}]' then raise exception 'Regular group included remedial data'; end if;
  rows := public.reporting_activity('2026-11-01','2026-11-02',p_grade=>'report-remedial');
  if not (rows @> '[{"metric":"sessions_completed","amount":"1"},{"metric":"attendance_unmarked","amount":"1"}]')
    then raise exception 'Remedial grade filter incorrect'; end if;
  if public.reporting_activity('2026-11-03','2026-11-04') <> '[]'::jsonb then raise exception 'Empty period incorrect'; end if;

  foreach actor in array array[learner_id,guardian_id] loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    rows := public.reporting_activity('2026-11-01','2026-11-02');
    if not (rows @> '[{"metric":"attendance_present","amount":"1"}]')
        or rows @> '[{"metric":"attendance_unmarked"}]' or rows @> '[{"metric":"sessions_completed"}]'
      then raise exception 'Learner or guardian scope leaked: %', rows; end if;
  end loop;
  perform set_config('request.jwt.claim.sub',unrelated_id::text,true);
  rows := public.reporting_activity('2026-11-01','2026-11-02');
  if rows @> '[{"metric":"attendance_present"}]' then raise exception 'Peer attendance leaked'; end if;

  perform set_config('request.jwt.claim.sub',teacher_id::text,true);
  rows := public.reporting_activity('2026-11-01','2026-11-02',p_grade=>'report-remedial');
  if not (rows @> '[{"metric":"sessions_completed","amount":"1"}]') then raise exception 'Assigned teacher denied'; end if;
  foreach actor in array array[admin_id,manager_id] loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    if public.reporting_activity('2026-11-01','2026-11-02',p_grade=>'report-remedial') <> '[]'::jsonb
      then raise exception 'Undelegated staff saw remedial reports'; end if;
    insert into public.remedial_permissions values (actor,'view');
    rows := public.reporting_activity('2026-11-01','2026-11-02',p_grade=>'report-remedial');
    if not (rows @> '[{"metric":"sessions_completed","amount":"1"}]') then raise exception 'Delegated staff denied'; end if;
  end loop;

  if has_function_privilege('anon','public.reporting_activity(date,date,uuid,uuid,text,text,uuid,text)','execute')
    then raise exception 'Anonymous RPC execute enabled'; end if;

  update public.profiles set status='disabled' where user_id=learner_id;
  perform set_config('request.jwt.claim.sub',learner_id::text,true);
  set local role authenticated;
  begin
    perform public.reporting_activity('2026-11-01','2026-11-02');
    raise exception 'Suspended learner accessed reporting';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
rollback;
