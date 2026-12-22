begin;
set local lock_timeout='2s';
set local statement_timeout='12s';
-- Recheck trusted Auth metadata even if an active account was tagged after sign-in.
do $guard$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='liveschool_internal.active_request_account()'::regprocedure)
   is distinct from 'eb2f0af69b1eff31aa5e8b74109eadff' then raise exception 'Unexpected account guard'; end if;
end $guard$;
create or replace function liveschool_internal.active_request_account() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where user_id=auth.uid() and status='active')
   and exists(select from auth.sessions s join auth.users u on u.id=s.user_id
     where s.user_id=auth.uid() and not coalesce(u.raw_app_meta_data?'qa_run',false)
       and s.id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id'))
$$;
create trigger block_qa_business_reference before insert or update of sender_id on public.chat_messages
 for each row execute function liveschool_internal.reject_qa_business_reference('sender_id');
create trigger block_qa_business_reference before insert or update of student_id on public.lesson_completions
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id');
create trigger block_qa_business_reference before insert or update of student_id on public.remedial_join_requests
 for each row execute function liveschool_internal.reject_qa_business_reference('student_id');
create trigger block_qa_business_reference before insert or update of teacher_user_id,requester_id on public.teacher_applications
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher_user_id','requester_id');
create trigger block_qa_business_reference before insert or update of user_id on public.teacher_profiles
 for each row execute function liveschool_internal.reject_qa_business_reference('user_id');
create trigger block_qa_business_reference before insert or update of owner_id on liveschool_internal.portal_files
 for each row execute function liveschool_internal.reject_qa_business_reference('owner_id');
create trigger block_qa_business_reference before insert or update of teacher,created_by on finance.agreements
 for each row execute function liveschool_internal.reject_qa_business_reference('teacher','created_by');
create trigger block_qa_business_reference before insert or update of student,payer on finance.bookings
 for each row execute function liveschool_internal.reject_qa_business_reference('student','payer');
create trigger block_qa_business_reference before insert or update of actor on finance.postings
 for each row execute function liveschool_internal.reject_qa_business_reference('actor');
create trigger block_qa_business_reference before insert or update of actor on finance.settlements
 for each row execute function liveschool_internal.reject_qa_business_reference('actor');
create trigger block_qa_business_reference before insert or update of requester_id,assigned_staff_id,escalated_manager_id on public.support_requests
 for each row execute function liveschool_internal.reject_qa_business_reference('requester_id','assigned_staff_id','escalated_manager_id');
create trigger block_qa_business_reference before insert or update of actor,student,reviewer,recommended_by on liveschool_internal.operational_requests
 for each row execute function liveschool_internal.reject_qa_business_reference('actor','student','reviewer','recommended_by');
-- SECURITY DEFINER family reads must not outlive the authenticated guardian session.
do $scope$
declare def text; needle text:='select liveschool_internal.messaging_active(p_student,';
begin
 select pg_get_functiondef(oid) into strict def from pg_proc
 where oid='liveschool_internal.family_scope(uuid,uuid)'::regprocedure
 and md5(replace(prosrc,chr(13),''))='9d3585308fa7c35325233c42d63cf53b';
 if cardinality(string_to_array(def,needle))<>2 then raise exception 'Unexpected family gate'; end if;
 execute replace(def,needle,'select (p_user=p_student or p_user is distinct from auth.uid() or liveschool_internal.active_request_account())
   and liveschool_internal.messaging_active(p_student,');
end $scope$;
commit;
