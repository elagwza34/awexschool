-- Keep release, embargo, identity and relationship checks in exam_results().
begin;
set local lock_timeout='4s';
set local statement_timeout='45s';
create function public.selected_exam_results(p_student uuid)
returns table(attempt uuid,exam uuid,title text,student_name text,score numeric,maximum numeric,
  passed boolean,published_at timestamptz,details jsonb,effective boolean)
language sql stable security definer set search_path='' as $$
 select r.* from public.exam_results() r join academic.attempts a on a.id=r.attempt
 where a.student=p_student and liveschool_internal.messaging_active(auth.uid(),array['parent'])
   and liveschool_internal.messaging_active(p_student,array['student'])
   and exists(select from public.guardian_links where guardian_id=auth.uid() and student_id=p_student)
 order by r.published_at desc,r.attempt
$$;
revoke all on function public.selected_exam_results(uuid) from public,anon,authenticated,service_role;
grant execute on function public.selected_exam_results(uuid) to authenticated;
commit;
