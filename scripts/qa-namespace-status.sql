-- Run with an authorized database operator session. No credentials or personal data.
with tagged as (
 select id,banned_until,raw_app_meta_data->>'qa_run' run
 from auth.users
 where raw_app_meta_data->>'qa_run' ~ '^[0-9a-f-]{36}$'
 and starts_with(email,'lsqa-'||(raw_app_meta_data->>'qa_run')||'-')
 and email like '%@example.com'
)
select count(distinct run) runs,count(*) accounts,count(*) filter(where banned_until>now()) disabled,
 (select count(*) from auth.sessions where user_id in(select id from tagged)) sessions,
 (select count(*) from auth.refresh_tokens where revoked is not true and user_id in(select id::text from tagged)) refresh_tokens,
 (select count(*) from public.guardian_links where guardian_id in(select id from tagged) or student_id in(select id from tagged)) links,
 (select count(*) from finance.orders where payer in(select id from tagged) or student in(select id from tagged)) orders,
 (select count(*) from storage.objects where owner_id in(select id::text from tagged)) files,
 (select count(*) from public.courses where teacher_id in(select id from tagged) and status='published') published_courses,
 (select count(*) from public.group_members where student_id in(select id from tagged)) memberships,
 (select count(*) from public.remedial_memberships where removed_at is null and student_id in(select id from tagged)) remedial,
 (select count(*) from finance.claims where submitted_by in(select id from tagged)) claims,
 (select count(*) from finance.entitlements where student in(select id from tagged)) entitlements,
 (select count(*) from liveschool_internal.operational_requests where actor in(select id from tagged) and reviewed is null) pending,
 (select count(*) from public.in_app_notifications where learner_id in(select id from tagged)
   and recipient_id not in(select id from tagged)) outside_learner_notifications,
 (select count(*) from public.class_sessions where teacher_id in(select id from tagged) and status='scheduled') scheduled
from tagged;
