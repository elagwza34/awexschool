begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('teacher_edition_grades','public.teacher_edition_grades() -> SETOF text','authenticated'),
('lesson_materials','public.lesson_materials(p_course uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from public.course_editions) or (select count(*) from public.lessons)<>101 or (select count(*) from public.lesson_completions)<>3 or not exists(select from storage.buckets where id='lesson-media' and not public) or (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and permissive='RESTRICTIVE' and (qual like '%lesson-media%' or with_check like '%lesson-media%'))<5 then raise exception 'Lesson policy mismatch';end if;
end $verify$;
select 2 as checked;
rollback;
