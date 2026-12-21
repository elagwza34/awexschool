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
 (select count(*) from storage.objects where owner_id in(select id::text from tagged)) files
from tagged;
