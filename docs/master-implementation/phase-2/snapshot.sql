-- One consistent statement. Output contains sensitive data. Use only through the protected backup script.
with source as (
select 'liveschool_internal.google_registrations' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from liveschool_internal.google_registrations r
union all
select 'public.assignment_review_history' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.assignment_review_history r
union all
select 'public.course_editions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_editions r
union all
select 'public.teacher_profile_changes' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_profile_changes r
union all
select 'academic.accommodations' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.accommodations r
union all
select 'academic.answer_reviews' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.answer_reviews r
union all
select 'academic.answers' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.answers r
union all
select 'academic.attempts' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.attempts r
union all
select 'academic.audit' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.audit r
union all
select 'academic.bank' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.bank r
union all
select 'academic.exams' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.exams r
union all
select 'academic.grade_history' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.grade_history r
union all
select 'academic.questions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.questions r
union all
select 'academic.releases' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.releases r
union all
select 'academic.rosters' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.rosters r
union all
select 'academic.scopes' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.scopes r
union all
select 'academic.versions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from academic.versions r
union all
select 'finance.agreements' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.agreements r
union all
select 'finance.audit' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.audit r
union all
select 'finance.claims' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.claims r
union all
select 'finance.coupons' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.coupons r
union all
select 'finance.delegations' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.delegations r
union all
select 'finance.earnings' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.earnings r
union all
select 'finance.entitlements' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.entitlements r
union all
select 'finance.expenses' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.expenses r
union all
select 'finance.flags' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.flags r
union all
select 'finance.legacy_access' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.legacy_access r
union all
select 'finance.managed_courses' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.managed_courses r
union all
select 'finance.methods' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.methods r
union all
select 'finance.offers' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.offers r
union all
select 'finance.orders' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.orders r
union all
select 'finance.payouts' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.payouts r
union all
select 'finance.postings' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.postings r
union all
select 'finance.refunds' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from finance.refunds r
union all
select 'liveschool_internal.announcement_batches' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from liveschool_internal.announcement_batches r
union all
select 'liveschool_internal.teacher_applicant_accounts' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from liveschool_internal.teacher_applicant_accounts r
union all
select 'liveschool_internal.teacher_applicant_signups' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from liveschool_internal.teacher_applicant_signups r
union all
select 'public.account_lifecycle_audit' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.account_lifecycle_audit r
union all
select 'public.account_roles' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.account_roles r
union all
select 'public.chat_messages' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.chat_messages r
union all
select 'public.chat_participants' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.chat_participants r
union all
select 'public.chat_threads' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.chat_threads r
union all
select 'public.class_sessions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.class_sessions r
union all
select 'public.course_assignment_submissions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_assignment_submissions r
union all
select 'public.course_assignments' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_assignments r
union all
select 'public.course_enrollment_review_events' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_enrollment_review_events r
union all
select 'public.course_enrollments' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_enrollments r
union all
select 'public.course_units' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.course_units r
union all
select 'public.courses' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.courses r
union all
select 'public.grades' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.grades r
union all
select 'public.group_join_requests' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.group_join_requests r
union all
select 'public.group_members' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.group_members r
union all
select 'public.group_payments' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.group_payments r
union all
select 'public.guardian_links' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.guardian_links r
union all
select 'public.in_app_notifications' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.in_app_notifications r
union all
select 'public.learning_groups' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.learning_groups r
union all
select 'public.lesson_completions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.lesson_completions r
union all
select 'public.lessons' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.lessons r
union all
select 'public.owner_account_activity' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.owner_account_activity r
union all
select 'public.permissions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.permissions r
union all
select 'public.profiles' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.profiles r
union all
select 'public.remedial_activity' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.remedial_activity r
union all
select 'public.remedial_classes' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.remedial_classes r
union all
select 'public.remedial_join_requests' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.remedial_join_requests r
union all
select 'public.remedial_memberships' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.remedial_memberships r
union all
select 'public.remedial_permissions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.remedial_permissions r
union all
select 'public.role_permissions' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.role_permissions r
union all
select 'public.roles' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.roles r
union all
select 'public.session_attendance' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.session_attendance r
union all
select 'public.session_attendance_events' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.session_attendance_events r
union all
select 'public.session_meetings' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.session_meetings r
union all
select 'public.session_roster_entries' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.session_roster_entries r
union all
select 'public.session_roster_snapshots' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.session_roster_snapshots r
union all
select 'public.site_settings' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.site_settings r
union all
select 'public.stages' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.stages r
union all
select 'public.subjects' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.subjects r
union all
select 'public.support_replies' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.support_replies r
union all
select 'public.support_request_activity' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.support_request_activity r
union all
select 'public.support_requests' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.support_requests r
union all
select 'public.teacher_applications' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_applications r
union all
select 'public.teacher_earnings' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_earnings r
union all
select 'public.teacher_intake_challenges' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_intake_challenges r
union all
select 'public.teacher_intake_rate_limits' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_intake_rate_limits r
union all
select 'public.teacher_profiles' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from public.teacher_profiles r
union all
select 'storage.buckets' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from storage.buckets r
union all
select 'storage.objects' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from storage.objects r
union all
select 'auth.users' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from auth.users r
union all
select 'auth.identities' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from auth.identities r
union all
select 'supabase_migrations.schema_migrations' as relation,coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) as payload from supabase_migrations.schema_migrations r
), archive as (
 select relation,payload::text as body from source
)
select relation,encode(convert_to(body,'UTF8'),'base64') as encoded,md5(body) as digest,
 jsonb_array_length(body::jsonb) as records,statement_timestamp() as captured
from archive order by relation;
