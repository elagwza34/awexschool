begin read only;
do $verify$
begin
 if exists(with expected(n,s,r) as (values ('publish_term','public.publish_term(p_label text, p_term text, p_items jsonb, p_multi bigint, p_full bigint) -> uuid','authenticated'),
('term_catalog','public.term_catalog() -> jsonb','authenticated'),
('quote_term','public.quote_term(p_package uuid, p_kind text, p_offers uuid[]) -> jsonb','authenticated'),
('accept_term','public.accept_term(p_package uuid, p_kind text, p_offers uuid[], p_request uuid, p_quote jsonb) -> uuid','authenticated'))
 select from expected e where not exists(select from pg_proc p where pronamespace='public'::regnamespace and p.proname=e.n
 and 'public.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid)=e.s
 and p.prosecdef and 'search_path=""'=any(p.proconfig)
 and not exists(select from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,p.oid,'execute')<>(x=e.r))))
 then raise exception 'API contract mismatch';end if;
 
 if exists(select from finance.orders) or exists(select from finance.entitlements) or exists(select from finance.postings) or exists(select from finance.offers) then raise exception 'Reconcile live orders first';end if; if has_function_privilege('anon','public.finance_place_order(uuid,uuid,uuid,text,uuid)','execute') then raise exception 'Anonymous order';end if;
end $verify$;
select 4 as checked;
rollback;
