create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;create schema liveschool_internal;
grant usage on schema auth,storage,liveschool_internal to anon,authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
create table auth.users(id uuid primary key,banned_until timestamptz,deleted_at timestamptz,raw_app_meta_data jsonb);
create table public.profiles(user_id uuid primary key,display_name text,status text default 'active');
create table public.account_roles(user_id uuid,role_code text);
create function liveschool_internal.messaging_active(uuid,text[])returns boolean language sql as $$select exists(select from public.account_roles a join public.profiles p using(user_id) where user_id=$1 and role_code=any($2) and status='active')$$;
create function liveschool_internal.active_request_account() returns boolean language sql as $$select current_setting('test.stale',true) is distinct from 'yes'$$;
create function liveschool_internal.assurance_ok() returns boolean language sql as $$select true$$;
create table public.teacher_profiles(user_id uuid primary key,full_name text,subject_id text,bio text,qualification text,experience_years integer,portrait_path text,onboarding_details jsonb);
create table public.teacher_profile_changes(id uuid primary key,teacher_id uuid,approved boolean,reviewed_at timestamptz);
create table liveschool_internal.specializations(teacher uuid,subject text,grade text,accepted boolean);
create table public.in_app_notifications(recipient_id uuid,event_type text,event_key text,source_id uuid,detail text,unique(recipient_id,event_type,event_key));
create table public.grades(id text,name text,stage_id text,position int);
create table public.stages(id text,name text);
create table public.subjects(id text,name text,category text,active boolean);
create table public.grade_subjects(subject_id text,grade_id text,academic_year int,branch text);
create table public.courses(id uuid,teacher_id uuid,title text,description text,track text,cover_path text,subject_id text,grade_id text,status text);
create table public.remedial_classes(id uuid,teacher_id uuid,name text,ends_on date,subject_id text,grade_id text,status text,proposal_mode text,starts_on date);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to anon,authenticated;
insert into auth.users(id) select ('00000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,4)i;
insert into profiles select id,'test' from auth.users;
insert into account_roles select id,case right(id::text,1) when '3' then 'admin' when '4' then 'support' else 'teacher' end from auth.users;
insert into subjects values('math','math','custom',true);
insert into teacher_profiles(user_id,full_name,subject_id,bio,onboarding_details) select user_id,'qa','math','secret@example.com','{"phone":"secret"}' from account_roles where role_code='teacher';

create function public.submit_teacher_identity(p_bio text,p_qualification text,p_phone text,p_name text,p_years integer) returns uuid language sql as $$
 insert into public.teacher_profile_changes(id,teacher_id) values(gen_random_uuid(),auth.uid()) returning id
$$;
create function public.replace_teacher_thumbnail(p_actor uuid,p_image text) returns boolean language sql as $$
 update public.teacher_profiles set portrait_path='/teachers/new.webp' where user_id=p_actor returning true
$$;
