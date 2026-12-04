alter table public.class_sessions alter column group_id set not null,
  alter column id set default gen_random_uuid(), alter column status set default 'scheduled';
alter table public.session_roster_entries add column display_name text, add column enrolled_at timestamptz;
alter table public.group_members add column enrolled_at timestamptz default now();
alter table public.session_attendance add column marked_at timestamptz, add column marked_by uuid,
  add primary key(session_id,student_id);
create table public.session_roster_snapshots(session_id uuid primary key,source text,captured_by uuid);
create table public.session_attendance_events(session_id uuid,student_id uuid,previous_status text,new_status text,marked_by uuid,marked_at timestamptz);
alter table public.class_sessions enable row level security;
grant select on public.class_sessions to authenticated;
insert into public.learning_groups(id,active) values('00000000-0000-0000-0000-000000000050',true);
insert into public.class_sessions(id,group_id,title,status)
values('00000000-0000-0000-0000-000000000051','00000000-0000-0000-0000-000000000050','Existing group session','completed');
insert into public.session_attendance(session_id,student_id,status)
values('00000000-0000-0000-0000-000000000051','00000000-0000-0000-0000-000000000052','present');
