begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('request_specialization','public.request_specialization(p_grade text, p_subject text, p_evidence text) -> boolean','authenticated'),
('review_specialization','public.review_specialization(p_id uuid, p_accept boolean, p_reason text) -> boolean','authenticated'),
('specialization_history','public.specialization_history(p_admin boolean) -> jsonb','authenticated'),
('teacher_propose_remedial','public.teacher_propose_remedial(p_id uuid, p_name text, p_grade text, p_mode text, p_plan text, p_goals text, p_start date, p_end date) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from public.remedial_classes) or exists(select from liveschool_internal.specializations) or (select count(*) from public.learning_groups)<>3 then raise exception 'Assignment baseline changed';end if;
end $verify$;
select 4 as checked;
rollback;
