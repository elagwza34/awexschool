begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('teacher_accept_agreement','public.teacher_accept_agreement(p_id uuid) -> boolean','authenticated'),
('teacher_fixed_agreements','public.teacher_fixed_agreements() -> jsonb','authenticated'),
('production_history','public.production_history(p_admin boolean) -> jsonb','authenticated'),
('review_production','public.review_production(p_id uuid, p_accept boolean, p_reason text, p_minor bigint) -> boolean','authenticated'),
('request_production','public.request_production(p_edition uuid, p_work text, p_reference text, p_evidence text) -> boolean','authenticated'),
('remedial_fee_options','public.remedial_fee_options() -> jsonb','authenticated'),
('issue_remedial_fee','public.issue_remedial_fee(p_class uuid, p_teacher uuid, p_minor bigint, p_start timestamp with time zone, p_end timestamp with time zone, p_reason text) -> uuid','authenticated'),
('confirm_execution','public.confirm_execution(p_session uuid) -> text','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.production_reviews'::regclass,'finance.agreement_acceptances'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.agreements) or exists(select from finance.earnings) or exists(select from finance.payouts) or exists(select from finance.postings) or exists(select from public.teacher_earnings) then raise exception 'Nonempty financial baseline';end if;
end $verify$;
select 8 as checked;
rollback;
