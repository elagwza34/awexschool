begin read only;
do $$
begin
 if to_regclass('finance.issued_seats') is not null or to_regclass('academic.operational_closures') is not null
  or to_regclass('liveschool_internal.held_messages') is not null
  or to_regprocedure('public.await_requester(uuid,text)') is not null
  or exists(select from information_schema.columns where (table_schema,table_name,column_name) in
  (('finance','refunds','rejected_at'),('liveschool_internal','support_clock','calendar')))
 then raise exception 'partial_or_prior_closure';end if;
 if to_regclass('finance.booking_items') is null or to_regclass('academic.pair_plans') is null
  or to_regprocedure('finance.approve_line(uuid,integer,time)') is null
  or to_regclass('liveschool_internal.support_clock') is null
 then raise exception 'closure_base_missing';end if;
end $$;
select count(*) as existing_allocations_without_new_provenance from finance.group_allocations;
select count(*) as claims_requiring_review from (
 select c.id from finance.claims c join finance.refunds r on r.claim=c.id
 join finance.orders o on o.id=c.order_id group by c.id,o.payable_minor having sum(r.amount_minor)>o.payable_minor
) conflicts;
select count(*) as service_clocks_without_new_snapshot from liveschool_internal.support_clock;
select p.oid::regprocedure as object_name,md5(pg_get_functiondef(p.oid)) as definition_hash
 from pg_proc p where p.pronamespace in ('public'::regnamespace,'finance'::regnamespace)
 and p.proname in ('approve_line','finance_cancel_order','finance_request_refund','remedial_evaluations','service_queue_controls');
rollback;
