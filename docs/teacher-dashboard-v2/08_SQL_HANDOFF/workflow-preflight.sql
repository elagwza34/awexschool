begin read only;
do $$ begin
 if to_regprocedure('public.teacher_workspace()') is null
 or to_regprocedure('public.teacher_review_mark(uuid,uuid,text,text,text)') is not null
 or to_regprocedure('public.teacher_edition_grades()') is not null
 or to_regclass('finance.agreement_acceptances') is not null
 or not exists(select from information_schema.columns where table_schema='finance' and table_name='offers' and column_name='remedial_id')
 or not exists(select from information_schema.columns where table_schema='public' and table_name='courses' and column_name='cover_path')
 or not exists(select from pg_trigger where tgname='finance_agreement_immutable' and tgrelid='finance.agreements'::regclass)
 then raise exception 'incompatible V2 baseline'; end if;
end $$;
select oid::regprocedure,md5(replace(prosrc,chr(13),'')) as digest from pg_proc
where pronamespace in ('public'::regnamespace,'finance'::regnamespace) and proname in
('save_course_edition','decide_course_edition','access_allowed','finance_catalog','finance_place_order',
'class_session_join_url','record_session_attendance','messaging_thread_list','messaging_thread_history')
order by 1;
rollback;
