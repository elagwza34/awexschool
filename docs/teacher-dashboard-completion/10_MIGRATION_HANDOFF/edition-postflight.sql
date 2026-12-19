begin read only;
do $check$
begin
 if position('lesson_shift' in pg_get_functiondef('public.decide_course_edition(uuid,text,text,bigint,integer)'::regprocedure))=0
   or has_function_privilege('anon','public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean)','execute')
 then raise exception 'Edition identity or grants mismatch'; end if;
 if exists(select from public.lesson_completions lc left join public.lessons l on l.id=lc.lesson_id where l.id is null)
 then raise exception 'Unmatched lesson completion'; end if;
end $check$;
select state,count(*) from public.course_editions group by state;
select count(*) from public.lesson_completions;
rollback;
