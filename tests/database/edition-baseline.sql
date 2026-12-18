alter table public.courses add column if not exists subject_id text, add column if not exists slug text,
 add column if not exists description text, add column if not exists track text;
create table if not exists public.grades(id text primary key);
create table if not exists public.teacher_profiles(user_id uuid primary key,subject_id text);
create table if not exists public.course_units(id uuid primary key,course_id uuid references public.courses,title text,position integer, unique(course_id,position));
create table if not exists public.lessons(id uuid primary key,unit_id uuid references public.course_units,title text,body text,position integer,unique(unit_id,position));
