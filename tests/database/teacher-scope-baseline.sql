create schema auth;
create schema liveschool_internal;
create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
create table profiles(user_id uuid primary key, status text, role_code text);
create function liveschool_internal.has_active_role(uuid,text[]) returns boolean language sql as $$
 select exists(select from public.profiles where user_id=$1 and status='active' and role_code=any($2))
$$;
create table courses(id uuid primary key, teacher_id uuid, status text);
create table learning_groups(id uuid primary key,course_id uuid,teacher_id uuid,active boolean);
create table group_members(group_id uuid,student_id uuid);
create table course_assignments(id uuid primary key default gen_random_uuid(),course_id uuid,title text not null,instructions text not null,due_on date,archived_at timestamptz);
create table course_assignment_submissions(assignment_id uuid references course_assignments,student_id uuid,feedback text,primary key(assignment_id,student_id));
alter table course_assignments enable row level security;
alter table course_assignment_submissions enable row level security;
create function public.fixture_id(int) returns uuid language sql immutable as $$select lpad($1::text,32,'0')::uuid$$;
insert into profiles select fixture_id(i),case when i in (6,7) then 'suspended' else 'active' end,
  case when i in (4,5,7) then 'student' else 'teacher' end from generate_series(1,7) i;
insert into courses values(fixture_id(10),fixture_id(1),'published');
insert into learning_groups values(fixture_id(11),fixture_id(10),fixture_id(2),true),(fixture_id(12),fixture_id(10),fixture_id(6),true);
insert into group_members values(fixture_id(11),fixture_id(4)),(fixture_id(12),fixture_id(5)),(fixture_id(11),fixture_id(7));
insert into course_assignments values(fixture_id(20),fixture_id(10),'Legacy task','Shared instructions');
insert into course_assignment_submissions values(fixture_id(20),fixture_id(4)),(fixture_id(20),fixture_id(5));

alter table public.profiles add column display_name text;
alter table public.courses add column title text;
create table public.course_enrollments(course_id uuid,student_id uuid,status text);
create table public.guardian_links(guardian_id uuid,student_id uuid);
create table public.course_units(id uuid,course_id uuid);
create table public.lessons(id uuid,unit_id uuid);
create table public.lesson_completions(lesson_id uuid,student_id uuid,completed_at timestamptz);
insert into public.course_enrollments select fixture_id(10),fixture_id(i),'active' from unnest(array[4,5,7]) i;
insert into profiles values(fixture_id(8),'active','parent','linked'),(fixture_id(9),'active','parent','other');
insert into guardian_links values(fixture_id(8),fixture_id(4));
