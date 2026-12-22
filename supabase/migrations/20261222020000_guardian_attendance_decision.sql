begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

-- Use the accepted dispute snapshot. A later correction must not rewrite this history.
do $patch$
declare
  target regprocedure:='public.guardian_academic_options(uuid)'::regprocedure;
  body text;
  needle text:='''escalated'',d.escalated';
begin
  select pg_get_functiondef(oid) into strict body from pg_proc
    where oid=target and md5(replace(prosrc,chr(13),''))='c6971ad896a15afce1ff51c2c5adac44'
    and prosecdef;
  if array_length(string_to_array(body,needle),1)<>2 then raise exception 'Unexpected family history definition'; end if;
  execute replace(body,needle,needle||$fields$,
    'correction',case when o.kind='attendance_review' and o.decision and o.reviewed is not null and d.request=o.id
      then jsonb_build_object('previous',d.original,'current',d.desired,'at',o.reviewed) end$fields$);
end $patch$;
notify pgrst,'reload schema';
commit;
