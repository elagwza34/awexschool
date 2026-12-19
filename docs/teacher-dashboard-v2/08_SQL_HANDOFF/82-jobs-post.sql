begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('claim_meeting_job','public.claim_meeting_job(p_provider text) -> jsonb','service_role'),
('finish_meeting_job','public.finish_meeting_job(p_lease uuid, p_id text, p_link text, p_failure text) -> boolean','service_role'),
('meeting_provider_queue','public.meeting_provider_queue() -> jsonb','authenticated'),
('approve_meeting_provider','public.approve_meeting_provider(p_session uuid, p_revision timestamp with time zone, p_provider text, p_reason text) -> boolean','authenticated'),
('meeting_source','public.meeting_source(p_session uuid) -> jsonb','service_role'),
('receive_meeting_data','public.receive_meeting_data(p_session uuid, p_provider text, p_remote text, p_events jsonb, p_files jsonb) -> jsonb','service_role'),
('session_recordings','public.session_recordings(p_admin boolean) -> jsonb','authenticated'),
('approve_recording','public.approve_recording(p_id uuid, p_allow boolean) -> boolean','authenticated'),
('authorize_recording','public.authorize_recording(p_id uuid) -> boolean','authenticated'),
('recording_source','public.recording_source(p_id uuid) -> jsonb','service_role'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['liveschool_internal.session_sync'::regclass,'liveschool_internal.provider_members'::regclass,'liveschool_internal.session_artifacts'::regclass,'liveschool_internal.provider_reviews'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from public.session_meetings) or exists(select from liveschool_internal.session_sync) or (select count(*) from public.class_sessions)<>5 then raise exception 'Meeting state changed';end if;
end $verify$;
select 10 as checked;
rollback;
