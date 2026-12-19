begin read only;
do $$ begin
 if to_regprocedure('public.teacher_workspace()') is null or to_regprocedure('public.confirm_execution(uuid)') is null
 or to_regprocedure('public.exam_transition(uuid,text)') is null or to_regprocedure('public.finance_record_payout(uuid,text,text)') is null
 or to_regclass('liveschool_internal.session_requests') is null or to_regclass('finance.execution_confirmations') is null
 or to_regclass('finance.cycles') is not null or to_regclass('liveschool_internal.operational_requests') is not null
 or to_regprocedure('public.resolve_session_change(uuid,text,uuid,timestamp)') is not null
 then raise exception 'Unexpected Batch 04 schema'; end if;
 if exists(select 1 from (values ('course_assignments','author_id'),('course_assignment_submissions','response'),
 ('course_assignment_submissions','submitted_at'),('teacher_profiles','onboarding_details'),
 ('support_requests','assigned_staff_id'),('support_requests','escalated_manager_id'),('support_requests','service_category')) d(t,c)
 where not exists(select from information_schema.columns where table_schema='public' and table_name=d.t and column_name=d.c))
 or exists(select from information_schema.columns where table_schema='public' and
 table_name='course_assignments' and column_name='allow_late')
 then raise exception 'Review operational column drift'; end if;
 if exists(select from finance.earnings where session_id is not null group by session_id having count(*)>1)
 then raise exception 'Reconcile conflicting session entries'; end if;
end $$;
select to_regprocedure('cron.schedule(text,text,text)') is not null as scheduler_available;
select count(*) as courses_without_two_payout_admins from finance.managed_courses m
 where (select count(distinct actor) from finance.delegations d where d.course=m.course and permission='payouts'
 and liveschool_internal.messaging_active(actor,array['admin']))<2;
rollback;
