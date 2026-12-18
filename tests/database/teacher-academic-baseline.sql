alter table public.course_assignments alter column id set default gen_random_uuid(), add column title text, add column instructions text, add column if not exists archived_at timestamptz;
alter table public.course_assignment_submissions add primary key(assignment_id,student_id);
alter table public.course_assignments enable row level security;
alter table public.course_assignment_submissions enable row level security;
alter table public.course_assignment_submissions add column if not exists feedback text;
create function public.tid(int) returns uuid language sql immutable as $$select md5('academic'||$1::text)::uuid$$;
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


alter table teacher_profiles add column bio text, add column qualification text, add column onboarding_details jsonb default '{}';
