begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('resolve_session_change','public.resolve_session_change(p_request uuid, p_reply text, p_substitute uuid, p_start timestamp without time zone) -> boolean','authenticated'),
('finish_teaching_session','public.finish_teaching_session(p_session uuid) -> boolean','authenticated'),
('teacher_review_mark','public.teacher_review_mark(p_session uuid, p_student uuid, p_status text, p_previous text, p_reason text) -> boolean','authenticated'),
('session_change_list','public.session_change_list(p_admin boolean) -> jsonb','authenticated'),
('request_session_change','public.request_session_change(p_session uuid, p_kind text, p_reason text) -> boolean','authenticated'),
('review_session_request','public.review_session_request(p_request uuid, p_action text, p_reply text) -> boolean','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if (select md5(jsonb_agg(to_jsonb(c)-'correction_reason' order by c.id)::text) from public.session_attendance_events c) is distinct from '171545bcb2bd01cdd5851efa96158d78' or (select count(*) from public.session_attendance)<>1 or exists(select from liveschool_internal.session_requests) then raise exception 'Session state changed';end if;
end $verify$;
select 6 as checked;
rollback;
