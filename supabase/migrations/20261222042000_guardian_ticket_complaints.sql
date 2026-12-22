begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
-- Preserve ticket ownership, staff exclusions, idempotency and the existing audit trail.
do $patch$
declare def text; sig text;
 gate text:='elsif not (p_kind=''inquiry'' and liveschool_internal.final_account())';
begin
 select pg_get_functiondef(oid),md5(replace(prosrc,chr(13),'')) into strict def,sig
 from pg_proc where oid='public.submit_operation(text,uuid,uuid,text,uuid)'::regprocedure;
 if sig not in ('7a7a0b164183b6632f039b3c974b1dd7','c2cd556e9e662ef61cecc6b9565f5ee9')
 or cardinality(string_to_array(def,gate))<>2
 or position('requester_id=actor_id and assigned_staff_id is not null' in def)=0 then
  raise exception 'Unexpected operation gate';
 end if;
 execute replace(def,gate,$new$elsif not (p_kind='complaint' and coalesce(liveschool_internal.messaging_active(actor_id,array['parent']),false))
   and not (p_kind='inquiry' and liveschool_internal.final_account())$new$);
end $patch$;
commit;
