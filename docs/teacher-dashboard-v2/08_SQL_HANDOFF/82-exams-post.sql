begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('prepare_remedial_pair','public.prepare_remedial_pair(p_class uuid, p_template uuid, p_final uuid, p_rubric text, p_duration integer, p_pass numeric, p_until timestamp with time zone, p_before timestamp with time zone) -> boolean','authenticated'),
('remedial_evaluations','public.remedial_evaluations(p_view text, p_student uuid) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(v)-'grading_policy' order by v.id)::text) from academic.versions v) is distinct from '161e66cd982f9b07b86e3e95f3964256' or (select count(*) from academic.releases)<>1 or (select count(*) from academic.attempts)<>1 then raise exception 'Academic data mismatch';end if;if (select md5(jsonb_agg(to_jsonb(e)-'remedial'-'phase'-'template' order by e.id)::text) from academic.exams e) is distinct from 'cae3c3a5b09ec35f0381249435ed907e' or exists(select from public.remedial_memberships) or exists(select from public.remedial_classes) then raise exception 'Exam or membership state changed';end if;
end $verify$;
select 2 as checked;
rollback;
