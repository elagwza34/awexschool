-- Keep release, embargo, identity and relationship checks in exam_results().
begin;
set local lock_timeout='4s';
set local statement_timeout='45s';
do $pre$
begin
 if exists(select from pg_proc where pronamespace='public'::regnamespace and proname='selected_exam_results')
 or (select md5(prosrc) from pg_proc where oid='public.exam_results()'::regprocedure) is distinct from 'ccd4a92d95d7abfed63442afbdd06d05'
 or (select md5(prosrc) from pg_proc where oid='liveschool_internal.messaging_active(uuid,text[])'::regprocedure) is distinct from '0f7d8c923e091d8092f5e9a9441ddc82'
 then raise exception 'Unexpected exam prerequisite'; end if;
end $pre$;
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
do $verify$
declare f regprocedure:='public.selected_exam_results(uuid)'::regprocedure;
begin
 if not has_function_privilege('authenticated',f,'execute') or has_function_privilege('anon',f,'execute') or has_function_privilege('service_role',f,'execute')
 or not (select prosecdef and proargnames[1]='p_student' and pg_get_function_result(oid)=pg_get_function_result('public.exam_results()'::regprocedure) from pg_proc where oid=f)
 then raise exception 'unexpected API contract'; end if;
end $verify$;

rollback;
select to_regprocedure('public.selected_exam_results(uuid)') is null as rolled_back;
