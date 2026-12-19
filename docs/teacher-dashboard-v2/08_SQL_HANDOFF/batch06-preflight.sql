begin read only;
do $$ begin
 if to_regclass('auth.mfa_factors') is null or to_regrole('authenticator') is null
 or to_regclass('liveschool_internal.teacher_security') is not null or to_regclass('finance.destinations') is not null
 or to_regclass('finance.production_reviews') is not null or to_regclass('liveschool_internal.specializations') is not null
 or to_regprocedure('public.finance_session_queue()') is null or to_regprocedure('public.publish_group_homework(uuid,text,text,date,boolean)') is null
 or to_regprocedure('public.require_assurance()') is not null
 or exists(select from pg_db_role_setting s cross join lateral unnest(s.setconfig) x where s.setrole in (0,'authenticator'::regrole)
 and x like 'pgrst.db_pre_request=%') then raise exception 'Review Auth, existing hook and rollout state'; end if;
 if exists(select from (values('finance.agreements','agreements_mode_check'),('finance.agreements','agreements_check'),
 ('finance.earnings','earnings_check'),('finance.earnings','earnings_teacher_order_id_session_id_key')) v(t,c)
 where not exists(select from pg_constraint where conrelid=to_regclass(t) and conname=c and convalidated))
 then raise exception 'Review finance constraint drift'; end if;
end $$;
select conrelid::regclass,conname,pg_get_constraintdef(oid) from pg_constraint
where conrelid in ('finance.agreements'::regclass,'finance.earnings'::regclass) order by 1,2;
select status,count(*) from public.remedial_classes where status in ('active','scheduled') group by status;
select count(*) as unbound_existing_instructions from finance.payouts where settled_at is null;
select p.oid::regprocedure,md5(pg_get_functiondef(p.oid)),p.proacl from pg_proc p
where p.pronamespace in ('public'::regnamespace,'academic'::regnamespace,'finance'::regnamespace,'liveschool_internal'::regnamespace)
and p.proname in ('eligible','exam_responsible','exam_save_draft','exam_transition','exam_release','approve_group_order',
'teacher_propose_remedial','cover_candidates','class_session_join_url','save_course_edition','decide_course_edition',
'finance_agreement','confirm_execution','require_fixed_session','teacher_earning_entries','finance_set_cycle','check_settlement',
'finance_prepare_settlement','finance_session_queue') order by 1;
rollback;
