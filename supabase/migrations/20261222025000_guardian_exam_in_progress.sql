begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create function public.guardian_exam_in_progress(p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case when p_student<>auth.uid() and liveschool_internal.scoped_family('assessments',auth.uid(),p_student)
 then exists(select from academic.attempts a where a.student=p_student and a.submitted_at is null
   and a.deadline>statement_timestamp()) end
$$;
revoke all on function public.guardian_exam_in_progress(uuid) from public,anon,authenticated,service_role;
grant execute on function public.guardian_exam_in_progress(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
