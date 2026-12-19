begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('finance_set_cycle','public.finance_set_cycle(p_course uuid, p_teacher uuid, p_anchor timestamp with time zone, p_days integer, p_reason text) -> boolean','authenticated'),
('finance_prepare_settlement','public.finance_prepare_settlement(p_earning uuid, p_reason text) -> uuid','authenticated'),
('finance_session_queue','public.finance_session_queue() -> jsonb','authenticated'),
('bind_destination','public.bind_destination(p_id uuid, p_teacher uuid, p_channel text, p_suffix text, p_sealed text) -> boolean','service_role'),
('submit_destination','public.submit_destination(p_id uuid, p_channel text, p_suffix text, p_sealed text) -> boolean','authenticated'),
('verify_destination','public.verify_destination(p_id uuid, p_cancel boolean) -> boolean','authenticated'),
('review_destination','public.review_destination(p_id uuid, p_accept boolean, p_reason text, p_effective timestamp with time zone) -> boolean','authenticated'),
('destination_history','public.destination_history(p_admin boolean) -> jsonb','authenticated'),
('read_instruction','public.read_instruction(p_payout uuid) -> jsonb','authenticated'),
('record_transfer_evidence','public.record_transfer_evidence(p_payout uuid, p_phase text, p_reference text, p_reason text, p_fee bigint, p_bearer text, p_net bigint) -> boolean','authenticated'),
('transfer_statement','public.transfer_statement(p_admin boolean) -> jsonb','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 if exists(select from unnest(array['finance.cycles'::regclass,'finance.settlements'::regclass,'finance.destinations'::regclass,'finance.payout_destinations'::regclass,'finance.destination_envelopes'::regclass,'finance.transfer_evidence'::regclass]) t cross join unnest(array['authenticated','service_role','anon']) r where not (select relrowsecurity from pg_class where oid=t) or has_table_privilege(r,t,'select,insert,update,delete,truncate,references,trigger,maintain')) then raise exception 'Private table grant or RLS mismatch';end if;
 if exists(select from finance.agreements) or exists(select from finance.earnings) or exists(select from finance.payouts) or exists(select from finance.postings) or exists(select from public.teacher_earnings) then raise exception 'Nonempty financial baseline';end if; if exists(select from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,'public.finance_record_payout(uuid,text,text)','execute')) then raise exception 'Manual payout bypass';end if;
end $verify$;
select 11 as checked;
rollback;
