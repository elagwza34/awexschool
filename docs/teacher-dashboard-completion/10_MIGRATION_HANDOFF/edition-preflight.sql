begin read only;
do $check$
begin
 if to_regclass('public.course_editions') is null
  or to_regprocedure('public.save_course_edition(uuid,uuid,text,text,text,text,jsonb,boolean)') is null
  or to_regprocedure('public.decide_course_edition(uuid,text,text,bigint,integer)') is null
 then raise exception 'Install and validate the reviewed edition baseline in isolation first'; end if;
 if exists(select from public.course_units group by course_id having max(position)<>count(*) or min(position)<>1)
  or exists(select from public.lessons group by unit_id having max(position)<>count(*) or min(position)<>1)
 then raise exception 'Non-contiguous legacy positions need an identity review'; end if;
end $check$;
select state,count(*) from public.course_editions group by state;
select count(*) from public.lesson_completions;
rollback;
