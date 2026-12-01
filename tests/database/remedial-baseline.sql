create table if not exists public.grades(id text primary key, stage_id text);
create table public.subjects(id text primary key);
create table public.teacher_profiles(user_id uuid primary key references public.profiles(user_id), subject_id text not null references public.subjects(id));
alter table public.class_sessions add column group_id uuid references public.learning_groups(id);
