begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $pre$
begin
 if exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('teacher_hours','change_teacher_hours','teacher_homework_responses')) or
 (select md5(prosrc) from pg_proc where oid='liveschool_internal.messaging_active(uuid,text[])'::regprocedure) is distinct from '0f7d8c923e091d8092f5e9a9441ddc82'
 then raise exception 'Teacher prerequisites changed'; end if;
end $pre$;

-- Weekly Cairo wall times. A change never modifies an existing booking.
create table liveschool_internal.teacher_availability (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references auth.users(id),
  weekday smallint not null check (weekday between 0 and 6),
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null check (end_minute between 1 and 1440 and end_minute > start_minute),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
alter table liveschool_internal.teacher_availability enable row level security;
revoke all on liveschool_internal.teacher_availability from public, anon, authenticated;
create index teacher_availability_active on liveschool_internal.teacher_availability(teacher,weekday) where withdrawn_at is null;

create function public.teacher_hours(p_teacher uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'weekday',weekday,'start',start_minute,'end',end_minute)
 order by weekday,start_minute),'[]'::jsonb)
 from liveschool_internal.teacher_availability
 where teacher=coalesce(p_teacher,auth.uid()) and withdrawn_at is null
 and liveschool_internal.messaging_active(teacher,array['teacher'])
 and (teacher=auth.uid() or liveschool_internal.messaging_active(auth.uid(),array['admin']));
$$;

create function public.change_teacher_hours(p_day int,p_start int,p_end int,p_remove uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform 1 from public.profiles where user_id=actor and status='active' for update;
 if not found or not coalesce(liveschool_internal.messaging_active(actor,array['teacher']),false) then return false; end if;
 if p_remove is not null then
   update liveschool_internal.teacher_availability set withdrawn_at=now()
   where teacher=actor and id=p_remove and withdrawn_at is null;
   return found;
 end if;
 if num_nonnulls(p_day,p_start,p_end)<>3 or p_day not between 0 and 6 or p_start<0 or p_end>1440 or p_start>=p_end
 or exists(select from liveschool_internal.teacher_availability where teacher=actor and weekday=p_day and withdrawn_at is null
   and start_minute<p_end and end_minute>p_start) then return false; end if;
 insert into liveschool_internal.teacher_availability(teacher,weekday,start_minute,end_minute)
 values(actor,p_day,p_start,p_end);
 return true;
end $$;

-- Read responses only when the teacher opens the assignment. Authorship alone grants no access.
create function public.teacher_homework_responses(p_task uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_agg(jsonb_build_object('student',s.student_id,'name',p.display_name,'response',s.response,
   'feedback',s.feedback,'submitted',s.submitted_at) order by s.submitted_at,s.student_id)
 from public.course_assignments t
 join public.learning_groups g on g.id=t.group_id and g.course_id=t.course_id and g.active
 join public.course_assignment_submissions s on s.assignment_id=t.id
 join public.profiles p on p.user_id=s.student_id
 where t.id=p_task and t.archived_at is null and g.teacher_id=auth.uid()
 and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and liveschool_internal.messaging_active(s.student_id,array['student'])
 and exists(select from public.group_members m where m.group_id=g.id and m.student_id=s.student_id)
 and exists(select from public.course_enrollments e where e.course_id=g.course_id and e.student_id=s.student_id and e.status='active');
$$;
revoke all on function public.teacher_homework_responses(uuid) from public,anon;
grant execute on function public.teacher_homework_responses(uuid) to authenticated;

revoke all on liveschool_internal.teacher_availability from service_role;
revoke all on function public.teacher_hours(uuid),public.change_teacher_hours(int,int,int,uuid),public.teacher_homework_responses(uuid) from public,anon,service_role;
grant execute on function public.teacher_hours(uuid),public.change_teacher_hours(int,int,int,uuid) to authenticated;
do $verify$
declare f regprocedure;
begin
 foreach f in array array['public.teacher_hours(uuid)'::regprocedure,'public.change_teacher_hours(int,int,int,uuid)'::regprocedure,'public.teacher_homework_responses(uuid)'::regprocedure] loop
  if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute') or not (select prosecdef from pg_proc where oid=f) then raise exception 'Teacher ACL mismatch'; end if;
 end loop;
 if not (select relrowsecurity from pg_class where oid='liveschool_internal.teacher_availability'::regclass)
 or exists(select from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'liveschool_internal.teacher_availability','select,insert,update,delete,truncate,references,trigger,maintain'))
 then raise exception 'Availability access mismatch'; end if;
 if auth.uid() is not null or public.teacher_hours() is distinct from '[]'::jsonb or public.teacher_homework_responses(null) is not null then raise exception 'Unexpected access'; end if;
end $verify$;
rollback;
select to_regclass('liveschool_internal.teacher_availability') is null and to_regprocedure('public.teacher_hours(uuid)') is null as rolled_back;
