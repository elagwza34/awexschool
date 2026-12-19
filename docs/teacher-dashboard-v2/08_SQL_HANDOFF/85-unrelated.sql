with qa as(select id from auth.users where raw_app_meta_data->>'qa_run'='851a9013-5364-470c-8d7d-57457fffbdf9'),sets as (
select 'public.profiles' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.profiles r where not exists(select from qa where qa.id=r.user_id)) scoped
union all
select 'public.account_roles' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.account_roles r where not exists(select from qa where qa.id=r.user_id)) scoped
union all
select 'public.guardian_links' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.guardian_links r where not exists(select from qa where qa.id=r.guardian_id)) scoped
union all
select 'public.teacher_profiles' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.teacher_profiles r where not exists(select from qa where qa.id=r.user_id)) scoped
union all
select 'public.courses' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.courses r where not exists(select from qa where qa.id=r.teacher_id)) scoped
union all
select 'public.course_editions' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.course_editions r where not exists(select from qa where qa.id=r.author_id)) scoped
union all
select 'public.learning_groups' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.learning_groups r where not exists(select from qa where qa.id=r.teacher_id)) scoped
union all
select 'public.class_sessions' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.class_sessions r where not exists(select from qa where qa.id=r.teacher_id)) scoped
union all
select 'public.course_enrollments' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.course_enrollments r where not exists(select from qa where qa.id=r.student_id)) scoped
union all
select 'public.group_members' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.group_members r where not exists(select from qa where qa.id=r.student_id)) scoped
union all
select 'public.in_app_notifications' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from public.in_app_notifications r where not exists(select from qa where qa.id=r.recipient_id)) scoped
union all
select 'finance.orders' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from finance.orders r ) scoped
union all
select 'finance.postings' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from finance.postings r ) scoped
union all
select 'finance.entitlements' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from finance.entitlements r ) scoped
union all
select 'finance.earnings' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from finance.earnings r ) scoped
union all
select 'finance.settlements' as label, count(*) n,md5(string_agg(h,'' order by h)) d from (select md5(to_jsonb(r)::text) h from finance.settlements r ) scoped
) select count(*) tables,sum(n) records,md5(string_agg(label||n::text||coalesce(d,''),',' order by label)) digest from sets;
