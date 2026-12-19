begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

do $$ begin if not has_function_privilege('authenticated','public.record_session_attendance(uuid,uuid,text)','execute') or exists(select from public.class_sessions where status<>'cancelled' and ends_at>now()-interval '24 hours') then raise exception 'attendance cutover changed'; end if; end $$;
revoke execute on function public.record_session_attendance(uuid,uuid,text) from public,anon,authenticated;

do $$ declare f regprocedure; begin
 foreach f in array array[
 'public.teacher_edition_grades()'::regprocedure,
 'public.teacher_propose_remedial(uuid,text,text,text,text,text,date,date)'::regprocedure,
 'public.teacher_review_mark(uuid,uuid,text,text,text)'::regprocedure,
 'public.teacher_session_marks(uuid)'::regprocedure,
 'public.teacher_fixed_agreements()'::regprocedure,
 'public.teacher_accept_agreement(uuid)'::regprocedure
 ] loop
 if has_function_privilege('anon',f,'execute') or not has_function_privilege('authenticated',f,'execute')
 or not exists(select from pg_proc where oid=f and prosecdef and proconfig @> array['search_path=""'])
 then raise exception 'unexpected grant or search path %',f; end if;
 end loop;
 if has_function_privilege('authenticated','public.record_session_attendance(uuid,uuid,text)','execute')
 or has_table_privilege('authenticated','finance.agreement_acceptances','INSERT')
 or not exists(select from pg_trigger where tgname='enforce_fixed_session' and tgenabled='O')
 or not exists(select from pg_trigger where tgname='provision_group_thread' and tgenabled='O')
 then raise exception 'review gates missing'; end if;
end $$;


rollback;
select has_function_privilege('authenticated','public.record_session_attendance(uuid,uuid,text)','execute') as rolled_back;
