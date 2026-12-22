begin;
set local lock_timeout='2s';
set local statement_timeout='10s';

-- Guard new actor references at the write boundary, including SECURITY DEFINER and service writes.
-- Narrow triggers leave unrelated edits, cleanup and historical records alone.
create function liveschool_internal.reject_qa_business_reference() returns trigger
language plpgsql security definer set search_path='' as $$
declare ids uuid[]:=array[auth.uid()]; k text; data jsonb:=to_jsonb(new);
begin
 foreach k in array tg_argv loop
   if not data ? k then raise exception 'Unexpected reference column';end if;
   ids:=array_append(ids,(data->>k)::uuid);
 end loop;
 if exists(select from auth.users u where u.id=any(ids) and u.raw_app_meta_data ? 'qa_run') then
   raise insufficient_privilege using message='Account unavailable';
 end if;
 return new;
end $$;
revoke all on function liveschool_internal.reject_qa_business_reference() from public,anon,authenticated,service_role;

create trigger block_qa_business_reference before insert or update of teacher_id on public.courses
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher_id');
create trigger block_qa_business_reference before insert or update of teacher_id on public.learning_groups
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher_id');
create trigger block_qa_business_reference before insert or update of teacher_id on public.class_sessions
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher_id');
create trigger block_qa_business_reference before insert or update of student_id on public.group_members
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id');
create trigger block_qa_business_reference before insert or update of teacher_id on public.remedial_classes
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher_id');
create trigger block_qa_business_reference before insert or update of student_id on public.remedial_memberships
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id');
create trigger block_qa_business_reference before insert or update of student_id,requester_id on public.course_enrollments
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id','requester_id');
create trigger block_qa_business_reference before insert or update of learner_id,recipient_id on public.in_app_notifications
 for each row execute function liveschool_internal.reject_qa_business_reference('learner_id','recipient_id');
create trigger block_qa_business_reference before insert or update of guardian_student,requester_id,counterpart_id on public.chat_threads
 for each row execute function liveschool_internal.reject_qa_business_reference('guardian_student','requester_id','counterpart_id');
create trigger block_qa_business_reference before insert or update of student_id on public.session_attendance
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id');
create trigger block_qa_business_reference before insert or update of student on academic.attempts
 for each row execute function liveschool_internal.reject_qa_business_reference('student');
create trigger block_qa_business_reference before insert or update of student,payer on finance.orders
 for each row execute function liveschool_internal.reject_qa_business_reference('student','payer');
create trigger block_qa_business_reference before insert or update of submitted_by on finance.claims
 for each row execute function liveschool_internal.reject_qa_business_reference('submitted_by');
create trigger block_qa_business_reference before insert or update of student on finance.entitlements
 for each row execute function liveschool_internal.reject_qa_business_reference('student');
commit;
