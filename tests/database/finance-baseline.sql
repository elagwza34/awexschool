create schema storage;
create table storage.objects (id uuid primary key default gen_random_uuid(),bucket_id text,name text);
create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
alter table storage.objects enable row level security;
create table public.lesson_completions(student_id uuid,lesson_id uuid);
alter table public.lesson_completions enable row level security;
create policy "Students read their accessible lesson completions" on public.lesson_completions for select to authenticated using(false);
create function liveschool_internal.has_active_role(p_actor uuid,p_roles text[])
returns boolean language sql stable as $$ select liveschool_internal.messaging_active(p_actor,p_roles) $$;
create function liveschool_internal.can_read_course_lessons(p_course_id uuid)
returns boolean language sql stable as $$ select false $$;
create table public.teacher_earnings(session_id uuid primary key);
