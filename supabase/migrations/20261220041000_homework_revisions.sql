begin;
set local lock_timeout='4s';
create table liveschool_internal.homework_revisions(
 permission uuid primary key default gen_random_uuid(),task uuid not null,student uuid not null,
 teacher uuid not null references public.profiles(user_id), granted_at timestamptz not null default clock_timestamp(),
 submitted_at timestamptz not null, previous_response text not null, previous_feedback text, replaced_at timestamptz,
 foreign key(task,student) references public.course_assignment_submissions(assignment_id,student_id)
);
create unique index open_homework_revision on liveschool_internal.homework_revisions(task,student) where replaced_at is null;
alter table liveschool_internal.homework_revisions enable row level security;
revoke all on liveschool_internal.homework_revisions from public,anon,authenticated;
create function public.homework_revisions(p_task uuid,p_student uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); teacher uuid;
begin
 select g.teacher_id into teacher from public.course_assignments a
 join public.learning_groups g on g.id=a.group_id and g.active and g.course_id=a.course_id
 join public.course_enrollments e on e.course_id=a.course_id and e.student_id=p_student and e.status='active'
 join public.group_members m on m.group_id=g.id and m.student_id=p_student and m.enrolled_at<=clock_timestamp()
 where a.id=p_task and a.archived_at is null and liveschool_internal.messaging_active(p_student,array['student'])
 and finance.access_allowed(p_student,a.course_id,g.id);
 if teacher is null or not coalesce((u=p_student or (teacher=u and liveschool_internal.messaging_active(u,array['teacher'])
 and exists(select from jsonb_array_elements(public.teacher_homework_responses(p_task)) r where (r->>'student')::uuid=p_student))),false)
 then return null;end if;
 return (select jsonb_build_object('versions',coalesce(jsonb_agg(jsonb_build_object('answer',previous_response,'feedback',previous_feedback,'at',submitted_at)
 order by submitted_at desc) filter(where replaced_at is not null),'[]'::jsonb),
 'permission',max(permission::text) filter(where replaced_at is null and homework_revisions.teacher=g_teacher))
 from (select h.*,g.teacher_id g_teacher from liveschool_internal.homework_revisions h
 join public.course_assignments a on a.id=h.task join public.learning_groups g on g.id=a.group_id
 where task=p_task and student=p_student) homework_revisions);
end $$;
create function public.permit_revision(p_task uuid,p_student uuid,p_at timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.course_assignment_submissions;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['teacher']),false) or auth.uid()=p_student then return false;end if;
 select * into s from public.course_assignment_submissions where assignment_id=p_task and student_id=p_student and submitted_at=p_at for update;
 if not found or public.homework_revisions(p_task,p_student) is null then return false;end if;
 insert into liveschool_internal.homework_revisions(task,student,teacher,submitted_at,previous_response,previous_feedback)
 values(p_task,p_student,auth.uid(),s.submitted_at,s.response,s.feedback) on conflict do nothing;
 if not found then return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(p_student,'academic_update',gen_random_uuid()::text,p_student);
 return true;
end $$;
create function public.replace_homework(p_task uuid,p_permission uuid,p_answer text)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s public.course_assignment_submissions; stamp timestamptz:=clock_timestamp();
begin
 if p_answer is null or length(trim(p_answer)) not between 1 and 10000 then return false;end if;
 select * into s from public.course_assignment_submissions where assignment_id=p_task and student_id=u for update;
 if not found or s.response=trim(p_answer) or (public.homework_revisions(p_task,u)->>'permission')::uuid is distinct from p_permission or p_permission is null
 or not exists(select from public.course_assignments where id=p_task and archived_at is null and
 (allow_late or due_on is null or due_on>=(stamp at time zone 'Africa/Cairo')::date) for share) then return false;end if;
 update liveschool_internal.homework_revisions set replaced_at=stamp,previous_feedback=s.feedback where permission=p_permission and student=u
 and task=p_task and replaced_at is null and submitted_at=s.submitted_at and previous_response=s.response;
 if not found then return false;end if;
 update public.course_assignment_submissions set response=trim(p_answer),feedback=null,submitted_at=stamp where assignment_id=p_task and student_id=u;
 return true;
end $$;
revoke all on function public.homework_revisions(uuid,uuid),public.permit_revision(uuid,uuid,timestamptz),public.replace_homework(uuid,uuid,text) from public,anon;
grant execute on function public.homework_revisions(uuid,uuid),public.permit_revision(uuid,uuid,timestamptz),public.replace_homework(uuid,uuid,text) to authenticated;
commit;
