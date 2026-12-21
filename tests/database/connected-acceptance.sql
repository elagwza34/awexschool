-- Exclusively for the disposable local cluster created by test-native-contracts.ps1.
do $$ begin
  if current_database()<>'qa85_connected' or inet_server_addr() is distinct from '127.0.0.1'::inet or not current_setting('plpgsql.check_asserts')::boolean
    then raise exception 'Wrong QA target'; end if;
end $$;
\set connected_qa on
\ir paid-booking-review.sql
\ir ../../supabase/migrations/20261220022000_term_reservations.sql
\ir term-holds.sql
\ir ../../supabase/migrations/20261220023000_subject_installments.sql
\ir ../../supabase/migrations/20261220025000_staged_subject_access.sql
\ir subject-installments.sql
alter table public.grades add column if not exists name text,add column if not exists position smallint;
update public.grades set name=id where name is null;
\ir ../../supabase/migrations/20261220040000_academic_operations.sql
\ir ../../supabase/migrations/20261220044000_learner_private_versions.sql
\ir ../../supabase/migrations/20261221080000_guardian_academic_actions.sql
\ir guardian-actions.sql
\ir learner-record.sql
\ir ../../supabase/migrations/20261221071000_family_balances.sql
-- The reporting template installs guardian_permissions before stage payments.
-- Reapply its scoped receipt substitutions after the stage fixture replaces both definitions.
do $$ declare r record;begin
 execute replace(pg_get_functiondef('finance.submit_line(uuid,uuid,text,uuid,text)'::regprocedure),
   'finance.student_scope(actor,item.student)','liveschool_internal.scoped_buyer(''payments'',actor,item.student)');
 for r in select proname,pg_get_functiondef(oid) body from pg_proc where pronamespace='public'::regnamespace
 and proname in ('finance_receipt_read_allowed','finance_receipt_insert_allowed','refund_items','finance_request_refund') loop
  r.body:=replace(r.body,'finance.student_scope(actor,item.student)','liveschool_internal.scoped_buyer(''refunds'',actor,item.student)');
  execute replace(r.body,'finance.student_scope(auth.uid(),o.student)',
    format('liveschool_internal.scoped_buyer(%L,auth.uid(),o.student)',case when r.proname='finance_receipt_read_allowed' then 'finance' when r.proname='refund_items' then 'finance,refunds' else 'payments' end));
 end loop;
end $$;
\ir ../../supabase/migrations/20261221090000_shared_stage_payers.sql
\ir ../../supabase/migrations/20261220030000_term_credit_upgrade.sql
\ir term-credit.sql
\ir ../../supabase/migrations/20261220024000_student_playback.sql
\ir student-playback.sql
\ir ../../supabase/migrations/20261220020000_student_my_groups_v2.sql
\ir student-groups-v2.sql
\ir message-hold.sql
\ir portal-files.sql
\ir service-levels.sql
\ir ../../supabase/migrations/20261220031000_student_support.sql
\ir ../../supabase/migrations/20261220032000_conversation_controls.sql
\ir student-operations.sql
\ir ../../supabase/migrations/20261220048000_student_indicator_and_message_cases.sql
\ir student-private-cases.sql
\ir ../../supabase/migrations/20261220049000_student_conflict_ticket.sql
\ir student-conflict.sql
\ir additional-specializations.sql
\ir academic-contexts.sql
\ir v21-grades.sql
\ir ../../supabase/migrations/20261220021000_student_homework_drafts.sql
\ir ../../supabase/migrations/20261220041000_homework_revisions.sql
\ir ../../supabase/migrations/20261220043000_remedial_skill_reports.sql
alter table public.course_assignments add column if not exists created_at timestamptz default now();
\ir ../../supabase/migrations/20261220046000_family_learning_report.sql
\ir ../../supabase/migrations/20261220047000_student_attendance_totals.sql
\ir attendance-totals.sql
do $$ begin execute replace(pg_get_functiondef('public.finance_submit_payment(uuid,uuid,text,uuid,text)'::regprocedure),'finance.student_scope(auth.uid(),student)','liveschool_internal.scoped_buyer(''payments'',auth.uid(),student)');end $$;
\ir ../../supabase/migrations/20261221091000_family_session_checkout.sql
\ir ../../supabase/migrations/20261221092000_family_term_orders.sql
\ir stage-payments.sql
\ir connected-operations.sql
\ir ../../supabase/migrations/20261220042000_exam_objections.sql
\ir ../../supabase/migrations/20261220045000_student_closure.sql
\ir student-closure.sql
\ir ../../supabase/migrations/20261221082000_guardian_exam_petitions.sql
\ir assessment-commissions.sql
\ir connected-review.sql
\ir teacher-departure.sql
